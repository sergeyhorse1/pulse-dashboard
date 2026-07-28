import boundaries from "eslint-plugin-boundaries";
import nextConfig from "eslint-config-next";

const eslintConfig = [
  ...nextConfig,
  {
    ignores: [
      "node_modules/",
      ".next/",
      "coverage/",
      "playwright-report/",
      "test-results/",
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      // shared поимённо, а не "src/*": катч-олл схлопнул бы фичи в один элемент и правило замолкло
      "boundaries/elements": [
        { type: "app", pattern: "src/app" },
        {
          type: "feature",
          pattern: "src/features/*",
          capture: ["featureName"],
        },
        {
          type: "shared",
          pattern: "src/{components,db,emails,hooks,lib,types}",
        },
      ],
      "boundaries/files": [{ category: "test", pattern: "**/*.test.{ts,tsx}" }],
    },
    rules: {
      "import/no-cycle": ["error", { maxDepth: Infinity }],
      // без него опечатка в паттерне элемента даёт тихий зелёный при открытых границах
      "boundaries/no-unknown-files": "error",
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            {
              allow: { to: { module: { origin: ["external", "core"] } } },
            },
            {
              from: { element: { type: "app" } },
              allow: {
                to: { element: { types: { anyOf: ["feature", "shared"] } } },
              },
            },
            {
              from: { element: { type: "shared" } },
              allow: { to: { element: { type: "shared" } } },
            },
            {
              from: { element: { type: "feature" } },
              allow: { to: { element: { type: "shared" } } },
            },
            // политики на свою же фичу нет: внутренние импорты правило и так не проверяет
            {
              from: { element: { type: "feature" } },
              disallow: {
                to: {
                  element: {
                    type: "feature",
                    captured: {
                      featureName: "!({{ from.element.captured.featureName }})",
                    },
                  },
                },
              },
              message:
                "Фича не импортирует другую фичу. Общее поднимается в shared (lib/components/hooks/types).",
            },
            {
              disallow: { to: { file: { categories: "test" } } },
              message: "Прод-код не импортирует тестовый файл.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
