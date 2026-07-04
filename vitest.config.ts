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
  },
});
