import { z } from "zod";

// URL-state дашборда (ADR-004): единственный источник — searchParams, не useState.
// searchParams = НЕДОВЕРЕННЫЙ ВВОД: битый/лишний/типо-битый ключ → безопасный дефолт,
// НИКОГДА не краш и не 500. Безопасность держится на .catch/.default per-field —
// parse() не бросает. Ослабление схемы (убрать .catch) обязано ронять hostile-тесты.

// Источник истины по значениям — pgEnum в src/db/schema.ts; дублируем плоско,
// чтобы не тянуть drizzle в клиентский бандл URL-хелперов.
export const PROVIDERS = [
  "stripe",
  "gumroad",
  "github",
  "npm",
  "twitter",
] as const;
export type Provider = (typeof PROVIDERS)[number];

const SORT_FIELDS = ["date", "value"] as const;
const SORT_ORDERS = ["asc", "desc"] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SEARCH_MAX = 100;

// Next 16 отдаёт значение как string | string[] | undefined (повтор ключа → массив).
type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const isoDate = z
  .string()
  .refine((v) => DATE_RE.test(v) && !Number.isNaN(Date.parse(v)))
  .optional()
  .catch(undefined);

const providerList = z
  .string()
  .transform((v) => {
    const valid = new Set<string>(PROVIDERS);
    return Array.from(
      new Set(
        v
          .split(",")
          .map((s) => s.trim())
          .filter((s) => valid.has(s)),
      ),
    ) as Provider[];
  })
  .catch([] as Provider[]);

const search = z
  .string()
  .transform((v) => v.trim().slice(0, SEARCH_MAX))
  .catch("");

const sort = z.enum(SORT_FIELDS).catch("date");
const order = z.enum(SORT_ORDERS).catch("desc");
const page = z.coerce.number().int().min(1).max(100_000).catch(1);

const dashboardSchema = z.object({
  from: isoDate,
  to: isoDate,
  providers: providerList.default([]),
  sort: sort.default("date"),
  order: order.default("desc"),
  search: search.default(""),
  page: page.default(1),
});

export type DashboardParams = z.infer<typeof dashboardSchema>;

export const DASHBOARD_DEFAULTS: DashboardParams = {
  from: undefined,
  to: undefined,
  providers: [],
  sort: "date",
  order: "desc",
  search: "",
  page: 1,
};

export function parseDashboardParams(raw: RawParams): DashboardParams {
  // Схема с per-field .catch не бросает — .parse безопасен на любом вводе.
  return dashboardSchema.parse({
    from: first(raw.from),
    to: first(raw.to),
    providers: first(raw.providers),
    sort: first(raw.sort),
    order: first(raw.order),
    search: first(raw.search),
    page: first(raw.page),
  });
}

// Каноничный URL: пишем только не-дефолтные значения, чтобы ссылки были чистыми.
export function dashboardParamsToSearchParams(
  params: Partial<DashboardParams>,
): URLSearchParams {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.providers && params.providers.length > 0) {
    sp.set("providers", params.providers.join(","));
  }
  if (params.sort && params.sort !== "date") sp.set("sort", params.sort);
  if (params.order && params.order !== "desc") sp.set("order", params.order);
  if (params.search) sp.set("search", params.search);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  return sp;
}
