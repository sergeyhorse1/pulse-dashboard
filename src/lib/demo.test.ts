import { describe, expect, it } from "vitest";

import { DEMO_EMAIL, assertDemoLoginAllowed } from "@/lib/demo";

describe("assertDemoLoginAllowed", () => {
  it("пропускает demo-аккаунт в dev при включённом флаге", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "development",
        demoLoginEnabled: true,
      }),
    ).not.toThrow();
  });

  // Высокорисковый инвариант (ADR demo-mode): prod закрыт ДАЖЕ с включённым флагом.
  it("в production кидает Error даже при demoLoginEnabled=true", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "production",
        demoLoginEnabled: true,
      }),
    ).toThrow(/production/i);
  });

  it("отклоняет чужой email", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: "attacker@evil.com",
        nodeEnv: "development",
        demoLoginEnabled: true,
      }),
    ).toThrow();
  });

  it("отклоняет demo при выключенном флаге в dev", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "development",
        demoLoginEnabled: false,
      }),
    ).toThrow();
  });
});
