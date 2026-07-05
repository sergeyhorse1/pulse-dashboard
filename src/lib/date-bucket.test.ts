import { describe, expect, it } from "vitest";

import {
  dateBucketsBack,
  toDateBucket,
  unixSecondsToDateBucket,
} from "@/lib/date-bucket";

describe("toDateBucket — UTC-канон", () => {
  it("день берётся в UTC, а не в локальной TZ", () => {
    // Момент, где UTC-день определён однозначно; результат не должен зависеть от
    // TZ раннера — это и есть суть канона.
    const d = new Date("2026-03-15T12:00:00Z");
    expect(toDateBucket(d)).toBe("2026-03-15");
  });

  it("повтор ТОГО ЖЕ момента → тот же бакет (идемпотентность держится)", () => {
    const ms = Date.UTC(2026, 2, 15, 23, 59, 0);
    expect(toDateBucket(new Date(ms))).toBe(toDateBucket(new Date(ms)));
  });
});

describe("граница суток: 23:xx и 00:xx соседних UTC-дней", () => {
  // Эти два момента лежат в РАЗНЫХ UTC-днях, но в одном локальном дне для TZ
  // западнее UTC (напр. America/New_York). Канон обязан дать разные бакеты.
  const lateDay15 = new Date("2026-03-15T23:30:00Z");
  const earlyDay16 = new Date("2026-03-16T02:30:00Z");

  it("маппятся в РАЗНЫЕ UTC-дни", () => {
    expect(toDateBucket(lateDay15)).toBe("2026-03-15");
    expect(toDateBucket(earlyDay16)).toBe("2026-03-16");
    expect(toDateBucket(lateDay15)).not.toBe(toDateBucket(earlyDay16));
  });
});

describe("unixSecondsToDateBucket", () => {
  it("unix-секунды Stripe → UTC-день", () => {
    const seconds = Math.floor(Date.UTC(2026, 6, 3, 6, 0, 0) / 1000);
    expect(unixSecondsToDateBucket(seconds)).toBe("2026-07-03");
  });

  it("секунда до полуночи и после — разные дни", () => {
    const before = Math.floor(Date.UTC(2026, 6, 3, 23, 59, 59) / 1000);
    const after = Math.floor(Date.UTC(2026, 6, 4, 0, 0, 1) / 1000);
    expect(unixSecondsToDateBucket(before)).toBe("2026-07-03");
    expect(unixSecondsToDateBucket(after)).toBe("2026-07-04");
  });
});

describe("dateBucketsBack", () => {
  it("N дней включает сегодня, отсортированы, UTC", () => {
    const now = new Date("2026-07-03T15:00:00Z");
    const buckets = dateBucketsBack(3, now);
    expect(buckets).toEqual(["2026-07-01", "2026-07-02", "2026-07-03"]);
  });

  it("пересекает границу месяца корректно", () => {
    const now = new Date("2026-03-02T00:30:00Z");
    expect(dateBucketsBack(3, now)).toEqual([
      "2026-02-28",
      "2026-03-01",
      "2026-03-02",
    ]);
  });
});
