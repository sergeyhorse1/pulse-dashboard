import { z } from "zod";

// Значения дублируют pgEnum из db/schema.ts плоским списком, чтобы не тянуть drizzle в клиентский бандл.
export const PROVIDERS = [
  "stripe",
  "gumroad",
  "github",
  "npm",
  "twitter",
] as const;
export type Provider = (typeof PROVIDERS)[number];

export const METRICS = [
  "mrr",
  "revenue",
  "net_revenue",
  "stars",
  "downloads",
  "followers",
] as const;
export type MetricName = (typeof METRICS)[number];

const SORT_FIELDS = ["date", "value"] as const;
const SORT_ORDERS = ["asc", "desc"] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SEARCH_MAX = 100;

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_MAX = 100;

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

const metricList = z
  .string()
  .transform((v) => {
    const valid = new Set<string>(METRICS);
    return Array.from(
      new Set(
        v
          .split(",")
          .map((s) => s.trim())
          .filter((s) => valid.has(s)),
      ),
    ) as MetricName[];
  })
  .catch([] as MetricName[]);

const sort = z.enum(SORT_FIELDS).catch("date");
const order = z.enum(SORT_ORDERS).catch("desc");
const page = z.coerce.number().int().min(1).max(100_000).catch(1);

// Клампим ПОСЛЕ catch, иначе pageSize=99999 упал бы в дефолт вместо потолка.
const pageSize = z.coerce
  .number()
  .int()
  .min(1)
  .catch(DEFAULT_PAGE_SIZE)
  .transform((n) => Math.min(n, PAGE_SIZE_MAX));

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

const metricsSchema = z.object({
  from: isoDate,
  to: isoDate,
  providers: providerList.default([]),
  metrics: metricList.default([]),
  search: search.default(""),
  sort: sort.default("date"),
  order: order.default("desc"),
  page: page.default(1),
  pageSize: pageSize.default(DEFAULT_PAGE_SIZE),
});

export type MetricsParams = z.infer<typeof metricsSchema>;

export const METRICS_DEFAULTS: MetricsParams = {
  from: undefined,
  to: undefined,
  providers: [],
  metrics: [],
  search: "",
  sort: "date",
  order: "desc",
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};

export function parseMetricsParams(raw: RawParams): MetricsParams {
  return metricsSchema.parse({
    from: first(raw.from),
    to: first(raw.to),
    providers: first(raw.providers),
    metrics: first(raw.metrics),
    search: first(raw.search),
    sort: first(raw.sort),
    order: first(raw.order),
    page: first(raw.page),
    pageSize: first(raw.pageSize),
  });
}

export function metricsParamsToSearchParams(
  params: Partial<MetricsParams>,
): URLSearchParams {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.providers && params.providers.length > 0) {
    sp.set("providers", params.providers.join(","));
  }
  if (params.metrics && params.metrics.length > 0) {
    sp.set("metrics", params.metrics.join(","));
  }
  if (params.search) sp.set("search", params.search);
  if (params.sort && params.sort !== "date") sp.set("sort", params.sort);
  if (params.order && params.order !== "desc") sp.set("order", params.order);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  if (params.pageSize && params.pageSize !== DEFAULT_PAGE_SIZE) {
    sp.set("pageSize", String(params.pageSize));
  }
  return sp;
}
