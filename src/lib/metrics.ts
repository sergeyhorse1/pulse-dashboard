export const METRICS = [
  "mrr",
  "revenue",
  "net_revenue",
  "stars",
  "downloads",
  "followers",
] as const;

export type Metric = (typeof METRICS)[number];

export const METRIC_LABEL: Record<Metric, string> = {
  mrr: "MRR",
  revenue: "Revenue",
  net_revenue: "Net revenue",
  stars: "Stars",
  downloads: "Downloads",
  followers: "Followers",
};
