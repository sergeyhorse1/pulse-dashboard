import "server-only";

import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import NextAuth, { AuthError } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Resend from "next-auth/providers/resend";
import { Resend as ResendClient } from "resend";

import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { MagicLinkEmail } from "@/emails/magic-link";
import { authConfig } from "@/lib/auth.config";
import { db } from "@/lib/db";
import { DEMO_EMAIL, assertDemoLoginAllowed } from "@/lib/demo";
import { env } from "@/lib/env";

// NODE_ENV мимо zod-схемы env намеренно: это режим сборки, а не наша переменная (тот же приём в db.ts).
function assertDemoLoginAllowedFromEnv(email: string): void {
  assertDemoLoginAllowed({
    email,
    nodeEnv: process.env.NODE_ENV,
    demoLoginEnabled: env.ENABLE_DEMO_LOGIN,
    allowPublicDemo: env.ALLOW_PUBLIC_DEMO,
  });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    Resend({
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM,
      // Обычный Error Auth.js глотает и уводит на pages.error; вызывающему коду он отдаёт только AuthError.
      async sendVerificationRequest({ identifier: email, url }) {
        const resend = new ResendClient(env.RESEND_API_KEY);
        try {
          const { error } = await resend.emails.send({
            from: env.EMAIL_FROM,
            to: email,
            subject: "Sign in to Pulse",
            react: MagicLinkEmail({ url }),
          });
          if (error) {
            throw new Error(error.name);
          }
        } catch (cause) {
          throw new AuthError("Failed to send magic link", { cause });
        }
      },
    }),
    Credentials({
      id: "demo",
      name: "Demo",
      credentials: {},
      async authorize() {
        assertDemoLoginAllowedFromEnv(DEMO_EMAIL);

        const existing = await db
          .select()
          .from(users)
          .where(eq(users.email, DEMO_EMAIL))
          .limit(1);

        if (existing[0]) {
          return existing[0];
        }

        const inserted = await db
          .insert(users)
          .values({ email: DEMO_EMAIL, name: "Demo Maker" })
          .returning();

        return inserted[0];
      },
    }),
  ],
});
