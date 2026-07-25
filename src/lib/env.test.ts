import { afterEach, describe, expect, it, vi } from "vitest";

const VALID: Record<string, string> = {
  DATABASE_URL: "postgresql://user:pass@db.example.com/pulse",
  AUTH_SECRET: "test-auth-secret",
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "Pulse <hello@pulse.dev>",
  NANGO_SECRET_KEY: "nango-test-key",
  NEXT_PUBLIC_NANGO_CONNECT_URL: "https://api.nango.dev",
  INNGEST_EVENT_KEY: "inngest-event-key",
  INNGEST_SIGNING_KEY: "signkey-test",
};

const ORIGINAL_ENV = { ...process.env };

// Модуль валидирует process.env на импорте, поэтому каждый кейс — свежий импорт
// с полностью пересобранным набором переменных (иначе окружение раннера/CI течёт в тест).
async function loadEnv(overrides: Record<string, string | undefined> = {}) {
  for (const key of [
    ...Object.keys(VALID),
    "ENABLE_DEMO_LOGIN",
    "ALLOW_PUBLIC_DEMO",
  ]) {
    delete process.env[key];
  }
  for (const [key, value] of Object.entries({ ...VALID, ...overrides })) {
    if (value !== undefined) process.env[key] = value;
  }
  vi.resetModules();
  return (await import("@/lib/env")).env;
}

afterEach(() => {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, ORIGINAL_ENV);
  vi.resetModules();
});

describe("env — валидное окружение", () => {
  it("парсит все обязательные переменные", async () => {
    const env = await loadEnv();
    expect(env.DATABASE_URL).toBe(VALID.DATABASE_URL);
    expect(env.AUTH_SECRET).toBe(VALID.AUTH_SECRET);
    expect(env.NANGO_SECRET_KEY).toBe(VALID.NANGO_SECRET_KEY);
    expect(env.INNGEST_SIGNING_KEY).toBe(VALID.INNGEST_SIGNING_KEY);
  });

  it("незнакомые переменные окружения не ломают парс", async () => {
    const env = await loadEnv({ SOME_UNRELATED_TOOL_FLAG: "1" });
    expect(env.EMAIL_FROM).toBe(VALID.EMAIL_FROM);
  });
});

describe("env — ENABLE_DEMO_LOGIN", () => {
  it("отсутствует → false", async () => {
    const env = await loadEnv();
    expect(env.ENABLE_DEMO_LOGIN).toBe(false);
  });

  it("строка 'true' → true", async () => {
    const env = await loadEnv({ ENABLE_DEMO_LOGIN: "true" });
    expect(env.ENABLE_DEMO_LOGIN).toBe(true);
  });

  // Флаг открывает demo-shortcut, поэтому «похожие на да» значения не должны его включать.
  it.each(["1", "TRUE", "yes", "on", ""])(
    "значение %o не включает demo-режим",
    async (value) => {
      const env = await loadEnv({ ENABLE_DEMO_LOGIN: value });
      expect(env.ENABLE_DEMO_LOGIN).toBe(false);
    },
  );
});

describe("env — ALLOW_PUBLIC_DEMO", () => {
  it("отсутствует → false", async () => {
    const env = await loadEnv();
    expect(env.ALLOW_PUBLIC_DEMO).toBe(false);
  });

  it("строка 'true' → true", async () => {
    const env = await loadEnv({ ALLOW_PUBLIC_DEMO: "true" });
    expect(env.ALLOW_PUBLIC_DEMO).toBe(true);
  });

  // Флаг снимает prod-lockout demo-входа, поэтому «похожие на да» значения его не включают.
  it.each(["1", "TRUE", "yes", "on", ""])(
    "значение %o не открывает публичный demo",
    async (value) => {
      const env = await loadEnv({ ALLOW_PUBLIC_DEMO: value });
      expect(env.ALLOW_PUBLIC_DEMO).toBe(false);
    },
  );
});

describe("env — невалидное окружение падает на старте", () => {
  it("нет AUTH_SECRET → Error с именем переменной", async () => {
    await expect(loadEnv({ AUTH_SECRET: undefined })).rejects.toThrow(
      /AUTH_SECRET/,
    );
  });

  it("пустая строка не проходит min(1)", async () => {
    await expect(loadEnv({ RESEND_API_KEY: "" })).rejects.toThrow(
      /RESEND_API_KEY/,
    );
  });

  it("DATABASE_URL не URL → Error", async () => {
    await expect(loadEnv({ DATABASE_URL: "not-a-url" })).rejects.toThrow(
      /DATABASE_URL/,
    );
  });

  it("NEXT_PUBLIC_NANGO_CONNECT_URL не URL → Error", async () => {
    await expect(
      loadEnv({ NEXT_PUBLIC_NANGO_CONNECT_URL: "api.nango.dev" }),
    ).rejects.toThrow(/NEXT_PUBLIC_NANGO_CONNECT_URL/);
  });

  it("сообщение перечисляет все проблемные переменные разом", async () => {
    await expect(
      loadEnv({ AUTH_SECRET: undefined, NANGO_SECRET_KEY: undefined }),
    ).rejects.toThrow(/AUTH_SECRET[\s\S]*NANGO_SECRET_KEY/);
  });
});
