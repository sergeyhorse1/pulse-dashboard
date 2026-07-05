"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  DEFAULT_PAGE_SIZE,
  parseMetricsParams,
  type MetricName,
  type MetricsParams,
  type Provider,
} from "@/lib/search-params";

type SortField = MetricsParams["sort"];

// Единый источник состояния таблицы — URL searchParams (ADR-004), не useState.
// Хук отдаёт распарсенные params (для UI), сырой строковый record (ключ запроса
// и вход server action) и сеттеры, пишущие в URL. Смена фильтра/сортировки/
// поиска сбрасывает page (иначе окажешься на несуществующей странице выборки).
export function useMetricsUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const key = searchParams.toString();
  const raw: Record<string, string> = Object.fromEntries(
    searchParams.entries(),
  );
  const params = parseMetricsParams(raw);

  function commit(sp: URLSearchParams) {
    startTransition(() => {
      const qs = sp.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  function next(): URLSearchParams {
    return new URLSearchParams(searchParams);
  }

  function setSort(field: SortField) {
    const sp = next();
    if (params.sort === field) {
      // тот же столбец → переключаем направление
      const order = params.order === "asc" ? "desc" : "asc";
      if (order === "desc") sp.delete("order");
      else sp.set("order", order);
    } else {
      sp.set("sort", field);
      sp.delete("order"); // новый столбец → дефолтное desc
    }
    if (field === "date") sp.delete("sort");
    sp.delete("page");
    commit(sp);
  }

  function setPage(page: number) {
    const sp = next();
    if (page <= 1) sp.delete("page");
    else sp.set("page", String(page));
    commit(sp);
  }

  function setPageSize(size: number) {
    const sp = next();
    if (size === DEFAULT_PAGE_SIZE) sp.delete("pageSize");
    else sp.set("pageSize", String(size));
    sp.delete("page");
    commit(sp);
  }

  function setSearch(value: string) {
    const sp = next();
    const trimmed = value.trim();
    if (trimmed) sp.set("search", trimmed);
    else sp.delete("search");
    sp.delete("page");
    commit(sp);
  }

  function toggleFromList(field: "providers" | "metrics", value: string) {
    const current = new Set(
      (searchParams.get(field) ?? "").split(",").filter(Boolean),
    );
    if (current.has(value)) current.delete(value);
    else current.add(value);
    const sp = next();
    if (current.size > 0) sp.set(field, Array.from(current).join(","));
    else sp.delete(field);
    sp.delete("page");
    commit(sp);
  }

  function setDateRange(from: string | null, to: string | null) {
    const sp = next();
    if (from) sp.set("from", from);
    else sp.delete("from");
    if (to) sp.set("to", to);
    else sp.delete("to");
    sp.delete("page");
    commit(sp);
  }

  function clearFilters() {
    const sp = next();
    for (const k of ["providers", "metrics", "from", "to", "search", "page"]) {
      sp.delete(k);
    }
    commit(sp);
  }

  return {
    params,
    raw,
    key,
    isPending,
    setSort,
    setPage,
    setPageSize,
    setSearch,
    toggleProvider: (p: Provider) => toggleFromList("providers", p),
    toggleMetric: (m: MetricName) => toggleFromList("metrics", m),
    setDateRange,
    clearFilters,
  };
}
