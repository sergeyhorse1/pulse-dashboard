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
      // shared-сегменты перечислены поимённо, а не через "src/*". Катч-олл
      // проглатывал бы src/features/* при любой опечатке в паттерне фичи: все
      // фичи схлопывались бы в один shared-элемент, кросс-фичевый импорт стал
      // бы внутренним и правило молча замолкало. Сейчас такая опечатка делает
      // файлы неизвестными, и no-unknown-files красит гейт.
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
      // Держит гейт честным: если паттерны элементов перестанут матчиться
      // (опечатка, регистр, нормализация пути), файлы станут неизвестными и
      // линтер покраснеет вместо тихого зелёного при открытых границах.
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
            // Импорты внутри одной фичи правило считает внутренними и не
            // проверяет, поэтому разрешающей политики на свою же фичу тут нет:
            // она бы висела мёртвой и создавала вид работающего правила.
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
