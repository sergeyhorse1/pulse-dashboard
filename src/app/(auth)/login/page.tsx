import { LoginForm } from "@/app/(auth)/login/login-form";
import { env } from "@/lib/env";

export default function LoginPage() {
  // Demo-кнопку показываем только там, где shortcut реально разрешён (prod-lockout — в guard'е).
  const showDemo =
    env.ENABLE_DEMO_LOGIN && process.env.NODE_ENV !== "production";

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <LoginForm showDemo={showDemo} />
    </main>
  );
}
