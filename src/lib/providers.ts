import { providerEnum } from "@/db/schema";

export type Provider = (typeof providerEnum.enumValues)[number];

export const PROVIDERS = providerEnum.enumValues;

type ProviderMeta = {
  /** Display name shown in the UI. */
  label: string;
  /** Short description of what gets pulled once connected. */
  blurb: string;
};

export const PROVIDER_META: Record<Provider, ProviderMeta> = {
  stripe: { label: "Stripe", blurb: "MRR, revenue and net revenue" },
  gumroad: { label: "Gumroad", blurb: "Sales and revenue" },
  github: { label: "GitHub", blurb: "Repository stars" },
  npm: { label: "npm", blurb: "Package downloads" },
  twitter: { label: "Twitter / X", blurb: "Follower count" },
};

// Nango integration id (providerConfigKey) per provider. Совпадает со слагом:
// в Nango Cloud integration настраивается под тем же id (см. ADR).
export function providerConfigKey(provider: Provider): string {
  return provider;
}

export function isProvider(value: unknown): value is Provider {
  return (
    typeof value === "string" &&
    (PROVIDERS as readonly string[]).includes(value)
  );
}
