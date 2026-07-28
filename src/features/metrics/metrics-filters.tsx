"use client";

import { useState } from "react";
import { CalendarIcon, ListFilterIcon, XIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Button, buttonVariants } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { METRICS, METRIC_LABEL, type Metric } from "@/lib/metrics";
import { PROVIDERS, type Provider } from "@/lib/providers";
import type { MetricsParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { PROVIDER_LABEL } from "./format";

function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function labelRange(from?: string, to?: string): string {
  if (!from && !to) return "Any date";
  const fmt = (d: string) =>
    parseDay(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (from && to) return `${fmt(from)} — ${fmt(to)}`;
  return from ? `From ${fmt(from)}` : `Until ${fmt(to!)}`;
}

export function MetricsFilters({
  params,
  onToggleProvider,
  onToggleMetric,
  onDateRange,
  onClear,
}: {
  params: MetricsParams;
  onToggleProvider: (provider: Provider) => void;
  onToggleMetric: (metric: Metric) => void;
  onDateRange: (from: string | null, to: string | null) => void;
  onClear: () => void;
}) {
  const [dateOpen, setDateOpen] = useState(false);
  const [range, setRange] = useState<DateRange | undefined>({
    from: params.from ? parseDay(params.from) : undefined,
    to: params.to ? parseDay(params.to) : undefined,
  });

  const activeCount =
    params.providers.length +
    params.metrics.length +
    (params.from || params.to ? 1 : 0);

  function onRangeSelect(nextRange: DateRange | undefined) {
    setRange(nextRange);
    if (nextRange?.from && nextRange?.to) {
      setDateOpen(false);
      onDateRange(formatDay(nextRange.from), formatDay(nextRange.to));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover open={dateOpen} onOpenChange={setDateOpen}>
        <PopoverTrigger
          className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
        >
          <CalendarIcon className="size-4" aria-hidden />
          {labelRange(params.from, params.to)}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar
            mode="range"
            numberOfMonths={2}
            defaultMonth={params.from ? parseDay(params.from) : undefined}
            selected={range}
            onSelect={onRangeSelect}
            autoFocus
          />
          {(params.from || params.to) && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                setRange(undefined);
                setDateOpen(false);
                onDateRange(null, null);
              }}
            >
              Clear dates
            </Button>
          )}
        </PopoverContent>
      </Popover>

      <Popover>
        <PopoverTrigger
          className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
        >
          <ListFilterIcon className="size-4" aria-hidden />
          Filters
          {activeCount > 0 && (
            <span className="bg-primary text-primary-foreground ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.65rem] font-semibold tabular-nums">
              {activeCount}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-muted-foreground mb-0.5 text-xs font-medium">
              Providers
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {PROVIDERS.map((provider) => (
                <Button
                  key={provider}
                  size="xs"
                  variant={
                    params.providers.includes(provider) ? "default" : "outline"
                  }
                  aria-pressed={params.providers.includes(provider)}
                  onClick={() => onToggleProvider(provider)}
                >
                  {PROVIDER_LABEL[provider]}
                </Button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-2 flex flex-col gap-1.5">
            <legend className="text-muted-foreground mb-0.5 text-xs font-medium">
              Metrics
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {METRICS.map((metric) => (
                <Button
                  key={metric}
                  size="xs"
                  variant={
                    params.metrics.includes(metric) ? "default" : "outline"
                  }
                  aria-pressed={params.metrics.includes(metric)}
                  onClick={() => onToggleMetric(metric)}
                >
                  {METRIC_LABEL[metric]}
                </Button>
              ))}
            </div>
          </fieldset>
        </PopoverContent>
      </Popover>

      {activeCount > 0 && (
        <Button variant="ghost" size="sm" onClick={onClear} className="gap-1">
          <XIcon className="size-3.5" aria-hidden />
          Clear
        </Button>
      )}
    </div>
  );
}
