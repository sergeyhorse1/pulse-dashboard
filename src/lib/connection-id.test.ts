import { describe, expect, it } from "vitest";

import { deriveConnectionId } from "@/lib/connection-id";
import { PROVIDERS } from "@/lib/providers";

describe("deriveConnectionId", () => {
  it("детерминирован для одной пары (user, provider)", () => {
    expect(deriveConnectionId("u1", "github")).toBe(
      deriveConnectionId("u1", "github"),
    );
  });

  it("уникален по провайдеру внутри одного юзера", () => {
    const ids = new Set(PROVIDERS.map((p) => deriveConnectionId("u1", p)));
    expect(ids.size).toBe(PROVIDERS.length);
  });

  it("уникален по юзеру для одного провайдера (нельзя пересечься с чужим)", () => {
    expect(deriveConnectionId("u1", "github")).not.toBe(
      deriveConnectionId("u2", "github"),
    );
  });
});
