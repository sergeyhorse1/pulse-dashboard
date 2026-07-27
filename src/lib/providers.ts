import { providerEnum } from "@/db/schema";

export type Provider = (typeof providerEnum.enumValues)[number];

export const PROVIDERS = providerEnum.enumValues;

type ProviderMeta = {
  label: string;
  blurb: string;
};

export const PROVIDER_META: Record<Provider, ProviderMeta> = {
  stripe: { label: "Stripe", blurb: "MRR, revenue and net revenue" },
  gumroad: { label: "Gumroad", blurb: "Sales and revenue" },
  github: { label: "GitHub", blurb: "Repository stars" },
  npm: { label: "npm", blurb: "Package downloads" },
  twitter: { label: "Twitter / X", blurb: "Follower count" },
};

// Совпадение со слагом не случайно: интеграции в Nango Cloud заведены под этими же id.
export function providerConfigKey(provider: Provider): string {
  return provider;
}

export function isProvider(value: unknown): value is Provider {
  return (
    typeof value === "string" &&
    (PROVIDERS as readonly string[]).includes(value)
  );
}
