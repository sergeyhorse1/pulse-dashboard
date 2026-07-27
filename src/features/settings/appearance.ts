import { z } from "zod";

export const ACCENTS = ["default", "blue", "violet", "green"] as const;
export type Accent = (typeof ACCENTS)[number];
export const DEFAULT_ACCENT: Accent = "default";

export const ACCENT_COOKIE = "pulse_accent";

export const ACCENT_META: Record<Accent, { label: string; swatch: string }> = {
  default: { label: "Neutral", swatch: "oklch(0.205 0 0)" },
  blue: { label: "Blue", swatch: "oklch(0.55 0.17 255)" },
  violet: { label: "Violet", swatch: "oklch(0.52 0.2 285)" },
  green: { label: "Green", swatch: "oklch(0.52 0.13 155)" },
};

export const accentSchema = z.enum(ACCENTS);

export function parseAccent(value: unknown): Accent {
  const parsed = accentSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_ACCENT;
}

export const THEMES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEMES)[number];

export const THEME_META: Record<ThemeChoice, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};
