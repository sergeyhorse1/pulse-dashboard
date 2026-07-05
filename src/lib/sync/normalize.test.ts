import { describe, expect, it } from "vitest";

import {
  normalizeGithubStars,
  normalizeNpmDownloads,
  normalizeStripeCharges,
  normalizeStripeMrr,
} from "@/lib/sync/normalize";

const USER = "user-1";

function bySort<T extends { metric: string; date: string; currency: string | null }>(
  rows: T[],
): T[] {
  return [...rows].sort(
    (a, b) =>
      a.metric.localeCompare(b.metric) ||
      a.date.localeCompare(b.date) ||
      (a.currency ?? "").localeCompare(b.currency ?? ""),
  );
}

describe("normalizeStripeCharges", () => {
  const day15 = Math.floor(Date.UTC(2026, 2, 15, 12, 0, 0) / 1000);

  it("валовая и чистая выручка per день/валюта; комиссия из balance_transaction", () => {
    const rows = normalizeStripeCharges(
      [
        { amount: 10000, currency: "usd", created: day15, balance_transaction: { fee: 300 } },
        { amount: 5000, currency: "usd", created: day15, fee: 175 },
      ],
      USER,
    );
    const revenue = rows.find((r) => r.metric === "revenue");
    const net = rows.find((r) => r.metric === "net_revenue");
    expect(revenue).toMatchObject({ date: "2026-03-15", value: "150.00", currency: "usd" });
    expect(net).toMatchObject({ date: "2026-03-15", value: "145.25", currency: "usd" });
  });

  it("валюты не смешиваются в один бакет", () => {
    const rows = normalizeStripeCharges(
      [
        { amount: 10000, currency: "usd", created: day15 },
        { amount: 2000, currency: "eur", created: day15 },
      ],
      USER,
    );
    const revenue = rows.filter((r) => r.metric === "revenue");
    expect(revenue).toHaveLength(2);
    expect(revenue.find((r) => r.currency === "usd")?.value).toBe("100.00");
    expect(revenue.find((r) => r.currency === "eur")?.value).toBe("20.00");
  });

  it("граница суток: 23:30Z и 02:30Z следующего дня → разные UTC-бакеты", () => {
    const late = Math.floor(Date.UTC(2026, 2, 15, 23, 30, 0) / 1000);
    const early = Math.floor(Date.UTC(2026, 2, 16, 2, 30, 0) / 1000);
    const revenue = normalizeStripeCharges(
      [
        { amount: 1000, currency: "usd", created: late },
        { amount: 1000, currency: "usd", created: early },
      ],
      USER,
    ).filter((r) => r.metric === "revenue");
    expect(revenue.map((r) => r.date).sort()).toEqual(["2026-03-15", "2026-03-16"]);
  });

  it("возвращённые/неоплаченные/битые charge пропускаются, не роняют синк", () => {
    const rows = normalizeStripeCharges(
      [
        { amount: 10000, currency: "usd", created: day15 },
        { amount: 9999, currency: "usd", created: day15, refunded: true },
        { amount: 8888, currency: "usd", created: day15, paid: false },
        { amount: "oops", currency: "usd", created: day15 },
        { amount: 100, currency: null, created: day15 },
        {},
      ],
      USER,
    );
    expect(rows.find((r) => r.metric === "revenue")?.value).toBe("100.00");
  });
});

describe("normalizeStripeMrr", () => {
  it("месячные + годовые (÷12) активные подписки, per валюта", () => {
    const rows = normalizeStripeMrr(
      [
        { status: "active", items: [{ quantity: 2, price: { unit_amount: 2000, currency: "usd", recurring: { interval: "month" } } }] },
        { status: "active", items: [{ price: { unit_amount: 12000, currency: "usd", recurring: { interval: "year" } } }] },
        { status: "trialing", items: [{ price: { unit_amount: 500, currency: "eur", recurring: { interval: "month" } } }] },
        { status: "canceled", items: [{ price: { unit_amount: 99900, currency: "usd", recurring: { interval: "month" } } }] },
      ],
      USER,
      "2026-07-03",
    );
    const usd = rows.find((r) => r.currency === "usd");
    const eur = rows.find((r) => r.currency === "eur");
    // 2×2000 + 12000/12 = 4000 + 1000 = 5000 центов
    expect(usd).toMatchObject({ metric: "mrr", date: "2026-07-03", value: "50.00" });
    expect(eur?.value).toBe("5.00");
    // canceled НЕ учтена
    expect(rows.every((r) => r.value !== "999.00")).toBe(true);
  });

  it("нет активных подписок → нет строк", () => {
    expect(normalizeStripeMrr([{ status: "canceled" }], USER, "2026-07-03")).toEqual([]);
  });
});

describe("normalizeGithubStars", () => {
  it("сумма звёзд по репозиториям на дату", () => {
    const rows = normalizeGithubStars(
      [{ stargazers_count: 100 }, { stargazers_count: 220 }, { stargazers_count: "x" }],
      USER,
      "2026-07-03",
    );
    expect(rows).toEqual([
      { userId: USER, provider: "github", metric: "stars", date: "2026-07-03", value: "320", currency: null },
    ]);
  });

  it("нет валидных репо → пусто (не ряд с нулём)", () => {
    expect(normalizeGithubStars([{ stargazers_count: null }, {}], USER, "2026-07-03")).toEqual([]);
  });
});

describe("normalizeNpmDownloads", () => {
  it("серия per-day; битый day-формат и downloads отбрасываются", () => {
    const rows = normalizeNpmDownloads(
      {
        downloads: [
          { day: "2026-07-01", downloads: 1200 },
          { day: "not-a-date", downloads: 5 },
          { day: "2026-07-02", downloads: "oops" },
          { day: "2026-07-03", downloads: 900 },
        ],
      },
      USER,
    );
    expect(bySort(rows).map((r) => [r.date, r.value])).toEqual([
      ["2026-07-01", "1200"],
      ["2026-07-03", "900"],
    ]);
  });

  it("отсутствующий/битый downloads-массив → пусто, не краш", () => {
    expect(normalizeNpmDownloads({}, USER)).toEqual([]);
    expect(normalizeNpmDownloads({ downloads: "nope" } as never, USER)).toEqual([]);
  });
});
