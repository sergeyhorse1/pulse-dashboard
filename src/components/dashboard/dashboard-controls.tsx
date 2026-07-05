"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Button, buttonVariants } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { PROVIDERS, type Provider } from "@/lib/search-params";

const PROVIDER_LABEL: Record<Provider, string> = {
  stripe: "Stripe",
  gumroad: "Gumroad",
  github: "GitHub",
  npm: "npm",
  twitter: "Twitter / X",
};

// YYYY-MM-DD → Date (локальная полночь: календарь работает в календарных днях).
function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Date → YYYY-MM-DD по ЛОКАЛЬНЫМ компонентам (выбранный в календаре день, без
// TZ-сдвига, который дал бы toISOString у полуночи).
function formatDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function labelRange(from: string, to: string): string {
  const fmt = (d: string) =>
    parseDay(d).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  return `${fmt(from)} — ${fmt(to)}`;
}

export function DashboardControls({
  from,
  to,
  providers,
}: {
  from: string;
  to: string;
  providers: Provider[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState<DateRange | undefined>({
    from: parseDay(from),
    to: parseDay(to),
  });

  function commit(next: URLSearchParams) {
    next.delete("page"); // смена фильтра сбрасывает пагинацию
    startTransition(() => {
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  function onRangeSelect(next: DateRange | undefined) {
    setRange(next);
    if (next?.from && next?.to) {
      const sp = new URLSearchParams(searchParams);
      sp.set("from", formatDay(next.from));
      sp.set("to", formatDay(next.to));
      setOpen(false);
      commit(sp);
    }
  }

  function toggleProvider(provider: Provider) {
    const active = new Set(providers);
    if (active.has(provider)) active.delete(provider);
    else active.add(provider);
    const sp = new URLSearchParams(searchParams);
    const list = PROVIDERS.filter((p) => active.has(p));
    if (list.length > 0) sp.set("providers", list.join(","));
    else sp.delete("providers");
    commit(sp);
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-pending={isPending}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
        >
          <CalendarIcon className="size-4" aria-hidden />
          {labelRange(from, to)}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar
            mode="range"
            numberOfMonths={2}
            defaultMonth={parseDay(from)}
            selected={range}
            onSelect={onRangeSelect}
            autoFocus
          />
        </PopoverContent>
      </Popover>

      <div className="flex flex-wrap items-center gap-1.5">
        {PROVIDERS.map((provider) => {
          const active = providers.includes(provider);
          return (
            <Button
              key={provider}
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              onClick={() => toggleProvider(provider)}
            >
              {PROVIDER_LABEL[provider]}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
