import type { Metric } from "@/types/snapshot";

export type MetricKind = "money" | "count";

export type Aggregation = "sum" | "latest";

export const METRIC_KIND: Record<Metric, MetricKind> = {
  mrr: "money",
  revenue: "money",
  net_revenue: "money",
  stars: "count",
  downloads: "count",
  followers: "count",
};

export const METRIC_AGGREGATION: Record<Metric, Aggregation> = {
  mrr: "latest",
  revenue: "sum",
  net_revenue: "sum",
  stars: "latest",
  downloads: "sum",
  followers: "latest",
};
