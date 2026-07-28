import { describe, expect, it } from "vitest";

import { metricEnum, providerEnum } from "@/db/schema";
import { METRICS } from "@/lib/metrics";
import { PROVIDERS } from "@/lib/providers";

describe("pg-enum'ы и плоские константы", () => {
  it("provider: значения и порядок совпадают", () => {
    expect(providerEnum.enumValues).toEqual([...PROVIDERS]);
  });

  it("metric: значения и порядок совпадают", () => {
    expect(metricEnum.enumValues).toEqual([...METRICS]);
  });
});
