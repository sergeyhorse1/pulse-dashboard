export const DEMO_EMAIL = "demo@pulse.dev";

// Чистое ядро guard'а — без env/db, чтобы юнит-тест гонял все комбинации без бута Auth.js/env.
// Инвариант: prod закрыт ДАЖЕ при demoLoginEnabled=true (жёсткий double-guard).
export function assertDemoLoginAllowed(params: {
  email: string;
  nodeEnv: string | undefined;
  demoLoginEnabled: boolean;
}): void {
  const { email, nodeEnv, demoLoginEnabled } = params;

  if (email !== DEMO_EMAIL) {
    throw new Error("Demo login is only available for the demo account");
  }

  // Жёсткий инвариант: в проде shortcut запрещён при любом значении флага.
  if (nodeEnv === "production") {
    throw new Error("Demo login is disabled in production");
  }

  if (!demoLoginEnabled) {
    throw new Error("Demo login is disabled");
  }
}
