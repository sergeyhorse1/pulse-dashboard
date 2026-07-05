"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { connections } from "@/db/schema";
import { auth } from "@/lib/auth";
import { deriveConnectionId } from "@/lib/connection-id";
import { db } from "@/lib/db";
import { deleteNangoConnection } from "@/lib/nango";
import { isProvider, type Provider } from "@/lib/providers";

export type ActionResult = { ok: true } | { ok: false; error: string };

const CONNECTIONS_PATH = "/connections";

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
  if (!isProvider(rawProvider)) {
    return { ok: false, error: "Unknown provider." };
  }
  return { ok: true, userId, provider: rawProvider };
}

// Connect + reconnect: после успешного nango.auth на клиенте фиксируем connection.
// connectionId выводим из session user.id (клиентский не принимаем) → нельзя
// записать connection на чужого юзера. Upsert по (userId, provider) —
// повторный connect обновляет строку (в т.ч. status→active при reconnect), не дублит.
export async function connectProvider(
  rawProvider: unknown,
): Promise<ActionResult> {
  const guard = await requireSession(rawProvider);
  if (!guard.ok) return guard;
  const { userId, provider } = guard;

  const nangoConnectionId = deriveConnectionId(userId, provider);

  await db
    .insert(connections)
    .values({ userId, provider, nangoConnectionId, status: "active" })
    .onConflictDoUpdate({
      target: [connections.userId, connections.provider],
      set: { status: "active", nangoConnectionId },
    });

  revalidatePath(CONNECTIONS_PATH);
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
    .returning({ id: connections.id });

  if (updated.length === 0) {
    return { ok: false, error: "No active connection to disconnect." };
  }

  try {
    await deleteNangoConnection(provider, deriveConnectionId(userId, provider));
  } catch {
    // Nango уже мог удалить/не иметь connection — статус в нашей БД (источник
    // правды для UI) уже 'disconnected', этого достаточно. Токены не логируем.
  }

  revalidatePath(CONNECTIONS_PATH);
  return { ok: true };
}
