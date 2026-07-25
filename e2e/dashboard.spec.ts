import { expect, test } from "@playwright/test";

test.describe("дашборд", () => {
  test("KPI-карточки показывают значения и дельту к прошлому периоду", async ({
    page,
  }) => {
    await page.goto("/dashboard");

    const kpis = page.getByRole("region", { name: "Key metrics" });
    await expect(kpis).toBeVisible();

    for (const label of ["MRR", "Revenue", "Stars", "Downloads"]) {
      const card = kpis.locator("div").filter({ hasText: label }).first();
      await expect(card).toBeVisible();
    }

    // Значения не заглушки: хотя бы одна денежная сумма отрисована.
    await expect(kpis.getByText(/\$[\d,]+\.\d{2}/).first()).toBeVisible();
    await expect(kpis.getByText("vs previous period").first()).toBeVisible();
  });

  test("смена периода уходит в URL и пересчитывает заголовок", async ({
    page,
  }) => {
    await page.goto("/dashboard?from=2026-06-10&to=2026-06-20");

    await expect(page.getByText("2026-06-10 — 2026-06-20")).toBeVisible();
  });

  test("битые параметры периода не роняют страницу", async ({ page }) => {
    const response = await page.goto(
      "/dashboard?from=garbage&to=../../etc&providers=%3BDROP",
    );

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
  });
});
