"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";

import { signIn, signOut } from "@/lib/auth";

const DASHBOARD = "/dashboard";

const emailSchema = z.email();

export type LoginState = { error?: string };

export async function magicLinkSignIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  // searchParams/formData — недоверенный ввод: валидируем до signIn.
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { error: "Enter a valid email address." };
  }

  try {
    await signIn("resend", { email: parsed.data, redirectTo: DASHBOARD });
  } catch (error) {
    // signIn бросает redirect (NEXT_REDIRECT) при успехе — его НЕ глотаем.
    if (error instanceof AuthError) {
      return { error: "Could not send the magic link. Try again." };
    }
    throw error;
  }
  return {};
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}

export async function demoSignIn(): Promise<void> {
  try {
    await signIn("demo", { redirectTo: DASHBOARD });
  } catch (error) {
    // signIn бросает redirect (NEXT_REDIRECT) при успехе — пропускаем дальше.
    if (error instanceof AuthError) {
      redirect("/login?error=demo");
    }
    throw error;
  }
}
