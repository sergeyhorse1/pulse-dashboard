import type { Metric } from "@/lib/metrics";
import type { Provider } from "@/lib/providers";

export type SnapshotInput = {
  userId: string;
  provider: Provider;
  metric: Metric;
  date: string;
  value: string;
  currency: string | null;
};
