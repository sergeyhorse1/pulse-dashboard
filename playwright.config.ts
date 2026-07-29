import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// Именно localhost: с 127.0.0.1 dev-сервер Next считает запросы к /_next
// кросс-оригинными и режет их — страница отрендерится, но останется мёртвой.
const BASE_URL = `http://localhost:${PORT}`;

// Сессию логина переиспользуем между спеками: логинимся один раз в setup-проекте.
export const STORAGE_STATE = "e2e/.auth/user.json";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: STORAGE_STATE },
      dependencies: ["setup"],
    },
  ],
  // Демо-вход by design закрыт в production-сборке (guard бросает Error даже с
  // включённым флагом), поэтому e2e гоняем против dev-сервера.
  webServer: {
    command: `pnpm exec next dev --turbopack --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ENABLE_DEMO_LOGIN: "true",
      ALLOW_PUBLIC_DEMO: "true",
      AUTH_TRUST_HOST: "true",
    },
  },
});
