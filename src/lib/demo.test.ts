import { describe, expect, it } from "vitest";

import {
  DEMO_EMAIL,
  assertDemoLoginAllowed,
  isDemoLoginAllowed,
} from "@/lib/demo";

describe("assertDemoLoginAllowed", () => {
  it("пропускает demo-аккаунт в dev при включённом флаге", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "development",
        demoLoginEnabled: true,
        allowPublicDemo: false,
      }),
    ).not.toThrow();
  });

  // Высокорисковый инвариант (ADR demo-mode): prod закрыт для ENABLE_DEMO_LOGIN,
  // сколько бы он ни стоял в true — открыть prod может только осознанный публичный опт-ин.
  it("в production кидает Error даже при demoLoginEnabled=true", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "production",
        demoLoginEnabled: true,
        allowPublicDemo: false,
      }),
    ).toThrow(/production/i);
  });

  it("в production пропускает при allowPublicDemo=true", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "production",
        demoLoginEnabled: false,
        allowPublicDemo: true,
      }),
    ).not.toThrow();
  });

  it.each([
    { demoLoginEnabled: false, allowPublicDemo: false },
    { demoLoginEnabled: true, allowPublicDemo: false },
    { demoLoginEnabled: false, allowPublicDemo: true },
    { demoLoginEnabled: true, allowPublicDemo: true },
  ])("отклоняет чужой email при флагах %o", (flags) => {
    expect(() =>
      assertDemoLoginAllowed({
        email: "attacker@evil.com",
        nodeEnv: "development",
        ...flags,
      }),
    ).toThrow(/demo account/i);

    expect(() =>
      assertDemoLoginAllowed({
        email: "attacker@evil.com",
        nodeEnv: "production",
        ...flags,
      }),
    ).toThrow(/demo account/i);
  });

  it("отклоняет demo при выключенном флаге в dev", () => {
    expect(() =>
      assertDemoLoginAllowed({
        email: DEMO_EMAIL,
        nodeEnv: "development",
        demoLoginEnabled: false,
        allowPublicDemo: false,
      }),
    ).toThrow();
  });
});

describe("isDemoLoginAllowed", () => {
  it("в production разрешает только по allowPublicDemo", () => {
    expect(
      isDemoLoginAllowed({
        nodeEnv: "production",
        demoLoginEnabled: true,
        allowPublicDemo: false,
      }),
    ).toBe(false);

    expect(
      isDemoLoginAllowed({
        nodeEnv: "production",
        demoLoginEnabled: false,
        allowPublicDemo: true,
      }),
    ).toBe(true);
  });

  it("вне production идёт по demoLoginEnabled", () => {
    expect(
      isDemoLoginAllowed({
        nodeEnv: "development",
        demoLoginEnabled: true,
        allowPublicDemo: false,
      }),
    ).toBe(true);

    expect(
      isDemoLoginAllowed({
        nodeEnv: "test",
        demoLoginEnabled: false,
        allowPublicDemo: false,
      }),
    ).toBe(false);
  });
});
