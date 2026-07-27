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

export async function startConnectSession(
  rawProvider: unknown,
): Promise<SessionResult> {
  const guard = await requireSession(rawProvider);
  if (!guard.ok) return guard;
  const token = await createNangoSession(guard.userId, guard.provider);
  return { ok: true, token };
}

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
  // Гейт держим тут, а не в каждом экшне: новый мутирующий экшн подхватит его сам.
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

  // connectionId пришёл от клиента, поэтому спрашиваем Nango, чей он: осечка запроса или чужой владелец дают отказ без единой записи в БД.
  let ownerId: string | null;
  try {
    ownerId = await getNangoConnectionOwner(provider, nangoConnectionId);
  } catch {
    return { ok: false, error: "Could not verify the connection. Try again." };
  }
  if (ownerId !== userId) {
    return { ok: false, error: "This connection could not be verified." };
  }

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
    try {
      await inngest.send({
        name: connectionCreated.event,
        data: { userId, provider },
      });
    } catch {
      // connection уже записан, бэкфилл догонит крон
    }
  }

  revalidatePath(CONNECTIONS_PATH);
  return { ok: true };
}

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
    await deleteNangoConnection(provider, updated[0].nangoConnectionId);
  } catch {
    // у Nango этой connection могло уже не быть, а для UI источником правды всё равно служит наш статус
  }

  revalidatePath(CONNECTIONS_PATH);
  return { ok: true };
}
