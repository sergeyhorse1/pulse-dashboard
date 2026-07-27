import { describe, expect, it } from "vitest";

import { isConnected, toConnectionStatus } from "./connection-status";
import {
  PROVIDERS,
  PROVIDER_META,
  isProvider,
  providerConfigKey,
} from "@/lib/providers";

describe("toConnectionStatus", () => {
  it("маппит db-статусы в UI-статусы", () => {
    expect(toConnectionStatus("active")).toBe("connected");
    expect(toConnectionStatus("disconnected")).toBe("disconnected");
    expect(toConnectionStatus("error")).toBe("error");
  });

  it("нет строки в БД → 'none'", () => {
    expect(toConnectionStatus(undefined)).toBe("none");
  });

  it("подключённым считается только 'connected'", () => {
    expect(isConnected("connected")).toBe(true);
    for (const status of ["disconnected", "error", "none"] as const) {
      expect(isConnected(status)).toBe(false);
    }
  });
});

describe("реестр провайдеров", () => {
  it("у каждого провайдера есть подпись и описание", () => {
    for (const provider of PROVIDERS) {
      expect(PROVIDER_META[provider].label.length).toBeGreaterThan(0);
      expect(PROVIDER_META[provider].blurb.length).toBeGreaterThan(0);
    }
  });

  it("isProvider отбивает недоверенный ввод", () => {
    for (const provider of PROVIDERS) {
      expect(isProvider(provider)).toBe(true);
    }
    for (const value of [
      undefined,
      null,
      "",
      "Stripe",
      "stripe ",
      "toString",
      "__proto__",
      7,
      ["stripe"],
    ]) {
      expect(isProvider(value)).toBe(false);
    }
  });

  it("integration key совпадает со слагом провайдера", () => {
    for (const provider of PROVIDERS) {
      expect(providerConfigKey(provider)).toBe(provider);
    }
  });
});
