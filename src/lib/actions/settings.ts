"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { users } from "@/db/schema";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDemoReadOnly } from "@/lib/demo";
import { env } from "@/lib/env";
import { ACCENT_COOKIE, accentSchema } from "@/lib/settings/appearance";
import { profileSchema } from "@/lib/settings/profile";

export type ActionResult = { ok: true } | { ok: false; error: string };

// middleware НЕ покрывает server actions — каждый экшн сам зовёт auth() и скоупит
// запись по session userId (юзер не правит чужой профиль). Валидация zod ПОВТОРНО
// на сервере: клиентскую проверку (@hookform/resolvers) можно обойти, поэтому
// сервер сам отбивает пустое/слишком длинное имя ДО записи.
export async function updateProfile(raw: unknown): Promise<ActionResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return { ok: false, error: "You need to be signed in." };
  }

  if (
    isDemoReadOnly({
      allowPublicDemo: env.ALLOW_PUBLIC_DEMO,
      email: session.user?.email,
    })
  ) {
    return { ok: false, error: "Demo is read-only." };
  }

  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid profile.",
    };
  }

  await db
    .update(users)
    .set({ name: parsed.data.name })
    .where(eq(users.id, userId));

  revalidatePath("/settings");
  return { ok: true };
}

const ACCENT_MAX_AGE = 60 * 60 * 24 * 365; // год

// Акцент — appearance-настройка, живёт в cookie (не в БД): применяется на
// <html data-accent> в корневом layout при следующем рендере. auth() всё равно
// зовём — любая action-поверхность сама себя гейтит, — значение валидируем.
export async function updateAccent(raw: unknown): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, error: "You need to be signed in." };
  }

  const parsed = accentSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Unknown accent." };
  }

  const store = await cookies();
  store.set(ACCENT_COOKIE, parsed.data, {
    path: "/",
    maxAge: ACCENT_MAX_AGE,
    sameSite: "lax",
  });

  // Перерендерить весь layout — data-accent читается там.
  revalidatePath("/", "layout");
  return { ok: true };
}
