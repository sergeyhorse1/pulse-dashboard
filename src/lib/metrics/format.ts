import { METRIC_KIND } from "@/lib/dashboard/kpi";
import type { Provider } from "@/lib/providers";
import type { MetricName } from "@/lib/search-params";

// Клиент-safe: только type-import'ы + чистые данные, никакого drizzle/schema в
// бандле (те же соображения, что и с плоским PROVIDERS в search-params.ts).

export const PROVIDER_LABEL: Record<Provider, string> = {
  stripe: "Stripe",
  gumroad: "Gumroad",
  github: "GitHub",
  npm: "npm",
  twitter: "Twitter / X",
};

export const METRIC_LABEL: Record<MetricName, string> = {
  mrr: "MRR",
  revenue: "Revenue",
  net_revenue: "Net revenue",
  stars: "Stars",
  downloads: "Downloads",
  followers: "Followers",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  usd: "$",
  eur: "€",
  gbp: "£",
};

function group(intDigits: string): string {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// numeric(20,2)-строка из БД → человекочитаемое значение. Деньги: символ валюты
// + 2 знака; счётчики (stars/downloads): целое с группировкой. Форматируем на
// СТРОКЕ (без Number/float — крупные суммы не дрейфят).
export function formatMetricValue(
  metric: MetricName,
  value: string,
  currency: string | null,
): string {
  const trimmed = value.trim();
  const neg = trimmed.startsWith("-");
  const abs = neg ? trimmed.slice(1) : trimmed;
  const [intPart = "0", fracPart = ""] = abs.split(".");
  const intDigits = intPart === "" ? "0" : intPart;

  if (METRIC_KIND[metric] === "money") {
    const cents = (fracPart + "00").slice(0, 2);
    const sym = currency ? (CURRENCY_SYMBOL[currency.toLowerCase()] ?? "") : "";
    const suffix = currency && !sym ? ` ${currency.toUpperCase()}` : "";
    return `${neg ? "-" : ""}${sym}${group(intDigits)}.${cents}${suffix}`;
  }
  return `${neg ? "-" : ""}${group(intDigits)}`;
}
