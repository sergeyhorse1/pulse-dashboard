export const DEMO_EMAIL = "demo@pulse.dev";

type DemoLoginContext = {
  nodeEnv: string | undefined;
  demoLoginEnabled: boolean;
  allowPublicDemo: boolean;
};

// Чистое ядро guard'а — без env/db, чтобы юнит-тест гонял все комбинации без бута Auth.js/env.
// Инвариант: в prod shortcut открывает ТОЛЬКО allowPublicDemo; demoLoginEnabled там бессилен.
export function isDemoLoginAllowed(context: DemoLoginContext): boolean {
  if (context.allowPublicDemo) {
    return true;
  }

  return context.nodeEnv !== "production" && context.demoLoginEnabled;
}

export function isDemoReadOnly(context: {
  allowPublicDemo: boolean;
  email: string | null | undefined;
}): boolean {
  return context.allowPublicDemo && context.email === DEMO_EMAIL;
}

export function assertDemoLoginAllowed(
  params: DemoLoginContext & { email: string },
): void {
  if (params.email !== DEMO_EMAIL) {
    throw new Error("Demo login is only available for the demo account");
  }

  if (!isDemoLoginAllowed(params)) {
    throw new Error(
      params.nodeEnv === "production"
        ? "Demo login is disabled in production"
        : "Demo login is disabled",
    );
  }
}
