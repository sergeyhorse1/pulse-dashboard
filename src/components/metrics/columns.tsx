"use client";

import type { ColumnDef } from "@tanstack/react-table";

import { Badge } from "@/components/ui/badge";
import type { MetricRow } from "@/lib/actions/metrics";
import {
  METRIC_LABEL,
  PROVIDER_LABEL,
  formatMetricValue,
} from "@/lib/metrics/format";

// YYYY-MM-DD → "Jun 12, 2026" без TZ-сдвига (день трактуем как календарный).
function formatDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Какие столбцы сортируются на сервере (PLAN: только date/value).
export const SORTABLE = new Set(["date", "value"]);

// Подписи для меню видимости колонок.
export const COLUMN_LABELS: Record<string, string> = {
  date: "Date",
  provider: "Provider",
  metric: "Metric",
  value: "Value",
  currency: "Currency",
};

export const metricsColumns: ColumnDef<MetricRow>[] = [
  {
    id: "date",
    accessorKey: "date",
    header: "Date",
    cell: ({ row }) => (
      <span className="tabular-nums">{formatDate(row.original.date)}</span>
    ),
  },
  {
    id: "provider",
    accessorKey: "provider",
    header: "Provider",
    cell: ({ row }) => <Badge>{PROVIDER_LABEL[row.original.provider]}</Badge>,
  },
  {
    id: "metric",
    accessorKey: "metric",
    header: "Metric",
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {METRIC_LABEL[row.original.metric]}
      </span>
    ),
  },
  {
    id: "value",
    accessorKey: "value",
    header: "Value",
    cell: ({ row }) => (
      <span className="tabular-nums font-medium">
        {formatMetricValue(
          row.original.metric,
          row.original.value,
          row.original.currency,
        )}
      </span>
    ),
  },
  {
    id: "currency",
    accessorKey: "currency",
    header: "Currency",
    cell: ({ row }) => (
      <span className="text-muted-foreground tabular-nums">
        {row.original.currency ? row.original.currency.toUpperCase() : "—"}
      </span>
    ),
  },
];
