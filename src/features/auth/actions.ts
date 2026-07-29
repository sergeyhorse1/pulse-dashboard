"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";

import { signIn, signOut } from "@/lib/auth";
import { env } from "@/lib/env";

const DASHBOARD = "/dashboard";

const SEND_FAILED =
  "We couldn't send a magic link to that address. No email was delivered.";
const SEND_FAILED_ON_DEMO =
  "Email sign-in is switched off on this demo, so no link was sent. Use the demo account below to sign in.";

const emailSchema = z.email();

export type LoginState = { error?: string };

export async function magicLinkSignIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { error: "Enter a valid email address." };
  }

  try {
    await signIn("resend", { email: parsed.data, redirectTo: DASHBOARD });
  } catch (error) {
    // На успехе signIn бросает NEXT_REDIRECT, поэтому ловим только AuthError, остальное пробрасываем дальше.
    if (error instanceof AuthError) {
      return {
        error: env.ALLOW_PUBLIC_DEMO ? SEND_FAILED_ON_DEMO : SEND_FAILED,
      };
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
    if (error instanceof AuthError) {
      redirect("/login?error=demo");
    }
    throw error;
  }
}
