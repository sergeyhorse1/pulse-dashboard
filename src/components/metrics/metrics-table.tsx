"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronsUpDownIcon,
  InboxIcon,
  SearchXIcon,
} from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import type { MetricRow, MetricsResult } from "@/lib/actions/metrics";
import {
  useColumnVisibility,
  writeColumnVisibility,
} from "@/components/metrics/column-visibility";
import { metricsColumns, SORTABLE } from "@/components/metrics/columns";
import { useMetricsUrl } from "@/components/metrics/use-metrics-url";
import { MetricsSearch } from "@/components/metrics/metrics-search";
import { MetricsFilters } from "@/components/metrics/metrics-filters";
import { MetricsViewOptions } from "@/components/metrics/metrics-view-options";
import { MetricsPagination } from "@/components/metrics/metrics-pagination";

// Drawer нужен только по клику строки — грузим его (и Tanstack Query внутри) лениво,
// вне initial-бандла. Таблица server-driven: данные приходят пропом от Server
// Component, URL-навигация перерендеривает страницу (никакого клиентского fetch
// на критическом пути → лёгкий LCP).
const MetricDetailSheet = dynamic(
  () =>
    import("@/components/metrics/metric-detail-sheet").then(
      (m) => m.MetricDetailSheet,
    ),
  { ssr: false },
);

export function MetricsTable({ data }: { data: MetricsResult }) {
  const url = useMetricsUrl();
  const { params } = url;
  const columnVisibility = useColumnVisibility();

  const [selected, setSelected] = useState<MetricRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const rows = data.rows;
  const totalCount = data.totalCount;
  const pageCount = Math.max(1, Math.ceil(totalCount / params.pageSize));

  const table = useReactTable({
    data: rows,
    columns: metricsColumns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount,
    rowCount: totalCount,
    state: { columnVisibility },
    onColumnVisibilityChange: (updater) => {
      const nextVisibility =
        typeof updater === "function" ? updater(columnVisibility) : updater;
      writeColumnVisibility(nextVisibility);
    },
  });

  function openRow(row: MetricRow) {
    setSelected(row);
    setSheetOpen(true);
  }

  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const busy = url.isPending;
  const hasFilters =
    params.providers.length > 0 ||
    params.metrics.length > 0 ||
    params.search.length > 0 ||
    Boolean(params.from) ||
    Boolean(params.to);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <MetricsSearch value={params.search} onCommit={url.setSearch} />
        <div className="flex flex-wrap items-center gap-2">
          <MetricsFilters
            params={params}
            onToggleProvider={url.toggleProvider}
            onToggleMetric={url.toggleMetric}
            onDateRange={url.setDateRange}
            onClear={url.clearFilters}
          />
          <MetricsViewOptions table={table} />
        </div>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = SORTABLE.has(header.column.id);
                  const isSorted = params.sort === header.column.id;
                  const label = flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  );
                  return (
                    <TableHead key={header.id}>
                      {canSort ? (
                        <button
                          type="button"
                          onClick={() =>
                            url.setSort(header.column.id as "date" | "value")
                          }
                          className="text-foreground hover:bg-muted focus-visible:ring-ring/50 -mx-1 inline-flex items-center gap-1 rounded px-1 font-medium focus-visible:ring-2 focus-visible:outline-none"
                          aria-label={`Sort by ${header.column.id}`}
                        >
                          {label}
                          {isSorted ? (
                            params.order === "asc" ? (
                              <ArrowUpIcon className="size-3.5" aria-hidden />
                            ) : (
                              <ArrowDownIcon className="size-3.5" aria-hidden />
                            )
                          ) : (
                            <ChevronsUpDownIcon
                              className="text-muted-foreground size-3.5"
                              aria-hidden
                            />
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody
            className={cn(busy && "opacity-60 transition-opacity")}
            aria-busy={busy}
          >
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={visibleColumnCount} className="h-64 p-0">
                  {hasFilters ? (
                    <EmptyState
                      icon={SearchXIcon}
                      title="No metrics match these filters"
                      description="Try clearing the filters or widening the date range."
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={url.clearFilters}
                      >
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState
                      icon={InboxIcon}
                      title="No metrics yet"
                      description="Connect a provider and Pulse will start recording daily snapshots here."
                      action={{
                        label: "Connect a provider",
                        href: "/connections",
                      }}
                    />
                  )}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  onClick={() => openRow(row.original)}
                  tabIndex={0}
                  role="button"
                  aria-label="View snapshot details"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openRow(row.original);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <MetricsPagination
        page={params.page}
        pageSize={params.pageSize}
        totalCount={totalCount}
        onPage={url.setPage}
        onPageSize={url.setPageSize}
        disabled={busy}
      />

      {selected && (
        <MetricDetailSheet
          row={selected}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
        />
      )}
    </div>
  );
}
