import { z } from "zod";

// Акцент — пользовательская настройка внешнего вида: тонирует --primary
// (кнопки/ссылки). Хранится в cookie и применяется на <html data-accent> в
// корневом layout (SSR, без FOUC). Токены цвета — в globals.css; контраст
// primary-foreground на каждом акценте верифицирован вычислением (обе темы).
export const ACCENTS = ["default", "blue", "violet", "green"] as const;
export type Accent = (typeof ACCENTS)[number];
export const DEFAULT_ACCENT: Accent = "default";

// Cookie-имя вынесено сюда, чтобы layout (чтение) и server action (запись)
// ссылались на одну строку.
export const ACCENT_COOKIE = "pulse_accent";

// Свотч-цвет для пикера в настройках (light-значение акцента). Декоративный
// индикатор — смысл несёт подпись рядом, не сам цвет.
export const ACCENT_META: Record<Accent, { label: string; swatch: string }> = {
  default: { label: "Neutral", swatch: "oklch(0.205 0 0)" },
  blue: { label: "Blue", swatch: "oklch(0.55 0.17 255)" },
  violet: { label: "Violet", swatch: "oklch(0.52 0.2 285)" },
  green: { label: "Green", swatch: "oklch(0.52 0.13 155)" },
};

export const accentSchema = z.enum(ACCENTS);

// Недоверенный ввод (cookie / клиент): неизвестное значение → дефолт, не краш.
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
