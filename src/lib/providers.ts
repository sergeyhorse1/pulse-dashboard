export const PROVIDERS = [
  "stripe",
  "gumroad",
  "github",
  "npm",
  "twitter",
] as const;

export type Provider = (typeof PROVIDERS)[number];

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

export const PROVIDER_LABEL = Object.fromEntries(
  PROVIDERS.map((provider) => [provider, PROVIDER_META[provider].label]),
) as Record<Provider, string>;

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
