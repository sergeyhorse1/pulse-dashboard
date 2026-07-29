import { LoginForm } from "@/features/auth/login-form";
import { isDemoLoginAllowed } from "@/lib/demo";
import { env } from "@/lib/env";

export default function LoginPage() {
  // Предикат тот же, что в guard'е: иначе кнопка покажется там, где вход всё равно запрещён.
  const showDemo = isDemoLoginAllowed({
    nodeEnv: process.env.NODE_ENV,
    demoLoginEnabled: env.ENABLE_DEMO_LOGIN,
    allowPublicDemo: env.ALLOW_PUBLIC_DEMO,
  });

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <LoginForm
        showDemo={showDemo}
        mailRestricted={showDemo && env.ALLOW_PUBLIC_DEMO}
      />
    </main>
  );
}
