import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { demoSignIn } from "@/features/auth/actions";
import { isDemoLoginAllowed } from "@/lib/demo";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

export default function AuthErrorPage() {
  const showDemo = isDemoLoginAllowed({
    nodeEnv: process.env.NODE_ENV,
    demoLoginEnabled: env.ENABLE_DEMO_LOGIN,
    allowPublicDemo: env.ALLOW_PUBLIC_DEMO,
  });

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">
            We couldn&apos;t sign you in
          </h1>
          <p className="text-muted-foreground text-sm text-pretty">
            The sign-in link may have expired, or the email couldn&apos;t be
            delivered. Nothing changed on your account.
          </p>
        </div>

        <div className="space-y-3">
          <Link
            href="/login"
            className={cn(buttonVariants({ size: "lg" }), "w-full")}
          >
            Back to sign in
          </Link>
          {showDemo ? (
            <form action={demoSignIn}>
              <Button
                type="submit"
                variant="outline"
                size="lg"
                className="w-full"
              >
                Continue with demo account
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    </main>
  );
}
