"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { connections } from "@/db/schema";
import { connectionCreated, inngest, syncRequested } from "@/inngest/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDemoReadOnly } from "@/lib/demo";
import { env } from "@/lib/env";
import {
  createNangoSession,
  deleteNangoConnection,
  getNangoConnectionOwner,
} from "@/lib/nango";
import { isProvider, type Provider } from "@/lib/providers";

export type ActionResult = { ok: true } | { ok: false; error: string };
export type SessionResult =
  | { ok: true; token: string }
  | { ok: false; error: string };

const CONNECTIONS_PATH = "/connections";

// Минтит Connect session token для текущего юзера: фронт открывает OAuth-попап
// не с public key, а с этим токеном. Скоуп — session user.id, поэтому чужой
// connect не смайнтить. provider приходит от клиента (недоверенный) → валидируем
// через requireSession, затем скоупим сессию на его интеграцию (одна в пикере).
export async function startConnectSession(
  rawProvider: unknown,
): Promise<SessionResult> {
  const guard = await requireSession(rawProvider);
  if (!guard.ok) return guard;
  const token = await createNangoSession(guard.userId, guard.provider);
  return { ok: true, token };
}

// Общий гейт: middleware НЕ покрывает server actions — каждый экшн сам
// зовёт auth() и валидирует недоверенный provider ДО любой записи в БД.
async function requireSession(
  rawProvider: unknown,
): Promise<
  | { ok: true; userId: string; provider: Provider }
  | { ok: false; error: string }
> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return { ok: false, error: "You need to be signed in." };
  }
  // Гейт держим здесь, а не в каждом экшне: новый мутирующий экшн подхватит его через requireSession.
  if (
    isDemoReadOnly({
      allowPublicDemo: env.ALLOW_PUBLIC_DEMO,
      email: session.user?.email,
    })
  ) {
    return { ok: false, error: "Demo is read-only." };
  }
  if (!isProvider(rawProvider)) {
    return { ok: false, error: "Unknown provider." };
  }
  return { ok: true, userId, provider: rawProvider };
}

// Connect + reconnect: после события connect из Connect UI клиент передаёт
// РЕАЛЬНЫЙ connectionId, который Nango присвоил (session-token флоу запрещает клиенту
// задавать его сам). Т.к. id приходит от клиента, ОБЯЗАН ownership-verify на
// сервере: end_user connection'а должен совпасть с session userId — иначе клиент
// подсунул бы чужой id и читал чужие данные. Upsert по (userId, provider) —
// повторный connect обновляет строку (в т.ч. status→active при reconnect), не дублит.
export async function connectProvider(
  rawProvider: unknown,
  rawConnectionId: unknown,
): Promise<ActionResult> {
  const guard = await requireSession(rawProvider);
  if (!guard.ok) return guard;
  const { userId, provider } = guard;

  if (typeof rawConnectionId !== "string" || rawConnectionId.length === 0) {
    return { ok: false, error: "Missing connection id." };
  }
  const nangoConnectionId = rawConnectionId;

  // Ownership-verify (fail-closed): id недоверенный, поэтому спрашиваем Nango,
  // кому принадлежит connection. Ошибка запроса или несовпадение владельца →
  // отказ БЕЗ единой записи в БД. Проверку не логируем детально.
  let ownerId: string | null;
  try {
    ownerId = await getNangoConnectionOwner(provider, nangoConnectionId);
  } catch {
    return { ok: false, error: "Could not verify the connection. Try again." };
  }
  if (ownerId !== userId) {
    return { ok: false, error: "This connection could not be verified." };
  }

  // Уже активная connection → это избыточный повтор connect: не гоняем 90-дневный
  // бэкфилл заново (лишний удар по rate-limit провайдера). Бэкфилл нужен только на
  // первое подключение или реконнект из disconnected/error.
  const existing = await db
    .select({ status: connections.status })
    .from(connections)
    .where(
      and(eq(connections.userId, userId), eq(connections.provider, provider)),
    );
  const needsBackfill = existing.length === 0 || existing[0].status !== "active";

  await db
    .insert(connections)
    .values({ userId, provider, nangoConnectionId, status: "active" })
    .onConflictDoUpdate({
      target: [connections.userId, connections.provider],
      set: { status: "active", nangoConnectionId },
    });

  if (needsBackfill) {
    // Начальный бэкфилл 90 дней (backfill-функция Inngest). Событие — единственный
    // вход в воронку синка; connectionId сервер вывел сам. Сбой шины не валит
    // connect (строка уже active): бэкфилл — best-effort, cron потом подхватит.
    try {
      await inngest.send({
        name: connectionCreated.event,
        data: { userId, provider },
      });
    } catch {
      // проглатываем: connection записан, синк догонит по расписанию
    }
  }

  revalidatePath(CONNECTIONS_PATH);
  return { ok: true };
}

// Manual sync: кнопка в UI эмитит то же событие sync.requested, что и cron —
// единая воронка (runProviderSync с тем же троттлингом/concurrency/ретраями),
// НЕ отдельный force-путь мимо них. Скоуп по userId+provider: синк можно
// запросить ТОЛЬКО для СВОЕЙ активной connection (чужую/несуществующую/
// disconnected — нельзя). Emit best-effort: сбой шины возвращаем ошибкой, но не
// роняем — connection не тронут.
export async function requestSync(
  rawProvider: unknown,
): Promise<ActionResult> {
  const guard = await requireSession(rawProvider);
  if (!guard.ok) return guard;
  const { userId, provider } = guard;

  const existing = await db
    .select({ status: connections.status })
    .from(connections)
    .where(
      and(eq(connections.userId, userId), eq(connections.provider, provider)),
    );
  if (existing.length === 0 || existing[0].status !== "active") {
    return { ok: false, error: "Connect this provider before syncing." };
  }

  try {
    await inngest.send({
      name: syncRequested.event,
      data: { userId, provider },
    });
  } catch {
    return { ok: false, error: "Couldn’t queue the sync. Try again." };
  }

  return { ok: true };
}

// Disconnect: помечаем status 'disconnected'. WHERE скоупим по userId (ownership) —
// юзер А не может тронуть connection юзера Б. Отзыв на стороне Nango — best-effort,
// его сетевая/провайдерская ошибка не должна ронять экшн.
export async function disconnectProvider(
  rawProvider: unknown,
): Promise<ActionResult> {
  const guard = await requireSession(rawProvider);
  if (!guard.ok) return guard;
  const { userId, provider } = guard;

  const updated = await db
    .update(connections)
    .set({ status: "disconnected" })
    .where(
      and(eq(connections.userId, userId), eq(connections.provider, provider)),
    )
    .returning({ nangoConnectionId: connections.nangoConnectionId });

  if (updated.length === 0) {
    return { ok: false, error: "No active connection to disconnect." };
  }

  try {
    // Отзываем на стороне Nango по СОХРАНЁННОМУ id (реальный, присвоенный Nango),
    // не по вычислению — deterministic-схемы больше нет.
    await deleteNangoConnection(provider, updated[0].nangoConnectionId);
  } catch {
    // Nango уже мог удалить/не иметь connection — статус в нашей БД (источник
    // правды для UI) уже 'disconnected', этого достаточно. Токены не логируем.
  }

  revalidatePath(CONNECTIONS_PATH);
  return { ok: true };
}
