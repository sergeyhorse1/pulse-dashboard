"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { demoSignIn, magicLinkSignIn, type LoginState } from "./actions";

const initial: LoginState = {};

export function LoginForm({
  showDemo,
  mailRestricted,
}: {
  showDemo: boolean;
  mailRestricted: boolean;
}) {
  const [state, action, pending] = useActionState(magicLinkSignIn, initial);

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Sign in to Pulse
        </h1>
        <p className="text-muted-foreground text-sm">
          We&apos;ll email you a magic link for a password-free sign in.
        </p>
      </div>

      <form action={action} className="space-y-3">
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={mailRestricted ? "mail-notice" : undefined}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 h-9 w-full rounded-lg border px-3 text-sm outline-none focus-visible:ring-3"
        />
        {mailRestricted ? (
          <p
            id="mail-notice"
            className="text-muted-foreground text-sm text-pretty"
          >
            Email sign-in is switched off on this demo, whatever address you
            use. The demo account below signs you in instantly.
          </p>
        ) : null}
        {state.error ? (
          <p className="text-destructive-emphasis text-sm" role="alert">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Sending…" : "Send magic link"}
        </Button>
      </form>

      {showDemo ? (
        <form action={demoSignIn}>
          <Button type="submit" variant="outline" size="lg" className="w-full">
            Continue with demo account
          </Button>
        </form>
      ) : null}
    </div>
  );
}
