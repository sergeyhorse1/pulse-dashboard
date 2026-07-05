"use client";

import { useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getSnapshotDetail, type MetricRow } from "@/lib/actions/metrics";
import {
  METRIC_LABEL,
  PROVIDER_LABEL,
  formatMetricValue,
} from "@/lib/metrics/format";

const SYNC_STATUS_LABEL: Record<string, string> = {
  success: "Success",
  error: "Failed",
  partial: "Partial",
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

type SheetProps = {
  row: MetricRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Drawer ленив (dynamic import) → и Tanstack Query живёт только здесь, вне
// initial-бандла страницы. Свой QueryClient на этот поддерево.
export function MetricDetailSheet(props: SheetProps) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <MetricDetailSheetInner {...props} />
    </QueryClientProvider>
  );
}

function MetricDetailSheetInner({ row, open, onOpenChange }: SheetProps) {
  const { data, isLoading } = useQuery({
    queryKey: ["snapshot-detail", row?.id],
    queryFn: () => getSnapshotDetail(row!.id),
    enabled: open && !!row,
    staleTime: 30_000,
  });

  const run = data?.lastSyncRun ?? null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        aria-label="Snapshot details"
        className="w-full gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle>Snapshot details</SheetTitle>
          <SheetDescription>
            {row
              ? `${PROVIDER_LABEL[row.provider]} · ${METRIC_LABEL[row.metric]}`
              : ""}
          </SheetDescription>
        </SheetHeader>

        {row && (
          <div className="overflow-y-auto p-4">
            <dl className="divide-border divide-y">
              <Field label="Provider">
                <Badge>{PROVIDER_LABEL[row.provider]}</Badge>
              </Field>
              <Field label="Metric">{METRIC_LABEL[row.metric]}</Field>
              <Field label="Date">{row.date}</Field>
              <Field label="Value">
                <span className="tabular-nums">
                  {formatMetricValue(row.metric, row.value, row.currency)}
                </span>
              </Field>
              <Field label="Currency">
                {row.currency ? row.currency.toUpperCase() : "—"}
              </Field>
            </dl>

            <h3 className="text-muted-foreground mt-6 mb-1 text-xs font-medium tracking-wide uppercase">
              Latest sync run
            </h3>
            {isLoading ? (
              <div className="space-y-2 py-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-28" />
              </div>
            ) : run ? (
              <dl className="divide-border divide-y">
                <Field label="Status">
                  <Badge>{SYNC_STATUS_LABEL[run.status] ?? run.status}</Badge>
                </Field>
                <Field label="Started">{formatDateTime(run.startedAt)}</Field>
                {run.finishedAt && (
                  <Field label="Finished">
                    {formatDateTime(run.finishedAt)}
                  </Field>
                )}
                <Field label="Rows written">
                  <span className="tabular-nums">{run.rowsWritten}</span>
                </Field>
                {run.error && (
                  <div className="py-2">
                    <dt className="text-muted-foreground text-sm">Error</dt>
                    <dd className="text-destructive-emphasis mt-1 text-sm wrap-break-word">
                      {run.error}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-muted-foreground py-2 text-sm">
                No sync runs recorded for this provider yet.
              </p>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
