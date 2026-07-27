import type { metricEnum, providerEnum } from "@/db/schema";

export type Provider = (typeof providerEnum.enumValues)[number];
export type Metric = (typeof metricEnum.enumValues)[number];

export type SnapshotInput = {
  userId: string;
  provider: Provider;
  metric: Metric;
  date: string;
  value: string;
  currency: string | null;
};
