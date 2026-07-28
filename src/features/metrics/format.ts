import { METRIC_KIND } from "@/lib/metric-kind";
import type { Metric } from "@/lib/metrics";
import type { Provider } from "@/lib/providers";

export const PROVIDER_LABEL: Record<Provider, string> = {
  stripe: "Stripe",
  gumroad: "Gumroad",
  github: "GitHub",
  npm: "npm",
  twitter: "Twitter / X",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  usd: "$",
  eur: "€",
  gbp: "£",
};

function group(intDigits: string): string {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatMetricValue(
  metric: Metric,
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
