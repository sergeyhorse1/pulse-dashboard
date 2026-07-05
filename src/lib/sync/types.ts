import type { metricEnum, providerEnum } from "@/db/schema";

export type Provider = (typeof providerEnum.enumValues)[number];
export type Metric = (typeof metricEnum.enumValues)[number];

// Нормализованная строка снапшота — единственная форма, в которой данные
// провайдера доходят до metric_snapshots. Никаких сырых токенов/PII: только
// метрика, UTC-день, значение-строка и (для денег) код валюты.
export type SnapshotInput = {
  userId: string;
  provider: Provider;
  metric: Metric;
  date: string; // UTC YYYY-MM-DD, всегда через date-bucket
  value: string; // numeric(20,2): деньги — 2 знака, счётчики — целое-строка
  currency: string | null; // null для не-денежных метрик (stars/downloads/followers)
};
