import { resolve } from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    // компонентные тесты переключаются на jsdom докблоком @vitest-environment в шапке
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      // .tsx вне include: UI меряет e2e, иначе его доля размывает порог
      include: ["src/lib/**", "src/features/**/*.ts"],
      // хуки поимённо: под паттерн по имени файла уедет и рантайм публичного API
      exclude: [
        "**/*.test.{ts,tsx}",
        "src/db/seed.ts",
        "src/features/metrics/column-visibility.ts",
        "src/features/metrics/use-metrics-url.ts",
      ],
      thresholds: {
        statements: 82,
        branches: 75,
        functions: 77,
        lines: 82,
      },
    },
  },
});
