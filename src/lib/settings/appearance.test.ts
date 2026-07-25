import { describe, expect, it } from "vitest";

import {
  ACCENTS,
  ACCENT_META,
  DEFAULT_ACCENT,
  THEMES,
  THEME_META,
  accentSchema,
  parseAccent,
} from "@/lib/settings/appearance";

describe("parseAccent — недоверенный ввод из cookie", () => {
  it.each(ACCENTS)("известный акцент %s проходит как есть", (accent) => {
    expect(parseAccent(accent)).toBe(accent);
  });

  it.each([
    undefined,
    null,
    "",
    "BLUE",
    " blue ",
    "orange",
    "__proto__",
    "constructor",
    "blue; DROP TABLE users",
    42,
    true,
    ["blue"],
    { value: "blue" },
  ])("враждебное значение %o → дефолт, без throw", (value) => {
    expect(parseAccent(value)).toBe(DEFAULT_ACCENT);
  });
});

describe("реестр акцентов и тем", () => {
  it("у каждого акцента есть подпись и свотч", () => {
    for (const accent of ACCENTS) {
      expect(ACCENT_META[accent].label.length).toBeGreaterThan(0);
      expect(ACCENT_META[accent].swatch).toMatch(/^oklch\(/);
    }
    expect(Object.keys(ACCENT_META)).toHaveLength(ACCENTS.length);
  });

  it("дефолт входит в список акцентов", () => {
    expect(ACCENTS).toContain(DEFAULT_ACCENT);
    expect(accentSchema.safeParse(DEFAULT_ACCENT).success).toBe(true);
  });

  it("у каждой темы есть подпись", () => {
    for (const theme of THEMES) {
      expect(THEME_META[theme].length).toBeGreaterThan(0);
    }
    expect(Object.keys(THEME_META)).toHaveLength(THEMES.length);
  });
});
