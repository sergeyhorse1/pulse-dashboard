import { resolve } from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    // node по умолчанию; компонентные тесты объявляют jsdom докблоком
    // `// @vitest-environment jsdom` в шапке файла.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      // Порог держим на слое логики: shared lib плюс не-React файлы фич.
      // UI-компоненты меряет e2e, а не покрытие: их доля размывала бы порог
      // до бессмысленного, поэтому .tsx под include не попадает.
      include: ["src/lib/**", "src/features/**/*.ts"],
      // Исключаем только контейнеры (сами тесты и seed-скрипт). Файлы вида
      // types/constants НЕ исключаем: под таким фильтром рантайм публичного API
      // уезжает из-под порога незамеченным.
      exclude: ["**/*.test.{ts,tsx}", "src/db/seed.ts"],
      thresholds: {
        statements: 82,
        branches: 75,
        functions: 77,
        lines: 82,
      },
    },
  },
});
