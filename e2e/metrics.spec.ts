import { expect, type Page, test } from "@playwright/test";

const rowsOf = (page: Page) =>
  page.getByRole("button", { name: "View snapshot details" });

const summaryOf = (page: Page) => page.locator('p[aria-live="polite"]');

async function totalCount(page: Page): Promise<number> {
  const text = (await summaryOf(page).textContent()) ?? "";
  const match = text.match(/of ([\d,]+)/);
  expect(match, `не разобрал итог из "${text}"`).not.toBeNull();
  return Number(match![1].replace(/,/g, ""));
}

async function valueColumn(page: Page): Promise<number[]> {
  const cells = await page.locator("tbody tr td:nth-child(4)").allInnerTexts();
  return cells.map((t) => Number(t.replace(/[^\d.-]/g, "")));
}

test.describe("таблица метрик — серверная пагинация", () => {
  test("страница отдаёт не больше pageSize строк, хотя выборка больше", async ({
    page,
  }) => {
    await page.goto("/metrics");
    await expect(rowsOf(page).first()).toBeVisible();

    const total = await totalCount(page);
    // Без этого ассерт «≤ pageSize» был бы пустым: выборка обязана быть больше страницы.
    expect(total).toBeGreaterThan(25);

    await expect(rowsOf(page)).toHaveCount(25);
    await expect(summaryOf(page)).toHaveText(
      `1–25 of ${total.toLocaleString("en-US")}`,
    );
    await expect(
      page.getByText(`Page 1 of ${Math.ceil(total / 25)}`),
    ).toBeVisible();
  });

  test("другой pageSize тоже режется сервером, а не клиентом", async ({
    page,
  }) => {
    await page.goto("/metrics?pageSize=50");
    await expect(rowsOf(page).first()).toBeVisible();

    const total = await totalCount(page);
    expect(total).toBeGreaterThan(50);
    await expect(rowsOf(page)).toHaveCount(50);
  });

  test("переход на следующую страницу берёт следующий срез", async ({
    page,
  }) => {
    await page.goto("/metrics");
    await expect(rowsOf(page).first()).toBeVisible();
    const firstPageValues = await valueColumn(page);

    await page.getByRole("button", { name: "Next page" }).click();
    await page.waitForURL(/page=2/);

    await expect(rowsOf(page)).toHaveCount(25);
    await expect(summaryOf(page)).toContainText("26–50 of");
    expect(await valueColumn(page)).not.toEqual(firstPageValues);
  });

  test("потолок pageSize не обходится через URL", async ({ page }) => {
    await page.goto("/metrics?pageSize=99999");
    await expect(rowsOf(page).first()).toBeVisible();

    const count = await rowsOf(page).count();
    expect(count).toBeLessThanOrEqual(100);
  });
});

test.describe("таблица метрик — сортировка и фильтры", () => {
  test("сортировка по значению идёт через URL и переключает направление", async ({
    page,
  }) => {
    await page.goto("/metrics");
    await expect(rowsOf(page).first()).toBeVisible();

    await page.getByRole("button", { name: "Sort by value" }).click();
    await page.waitForURL(/sort=value/);
    await expect(rowsOf(page)).toHaveCount(25);

    const desc = await valueColumn(page);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));

    await page.getByRole("button", { name: "Sort by value" }).click();
    await page.waitForURL(/order=asc/);

    const asc = await valueColumn(page);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
  });

  test("фильтр по провайдеру сужает выборку на сервере", async ({ page }) => {
    await page.goto("/metrics");
    await expect(rowsOf(page).first()).toBeVisible();
    const totalBefore = await totalCount(page);

    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByRole("button", { name: "Stripe", exact: true }).click();
    await page.waitForURL(/providers=stripe/);

    const totalAfter = await totalCount(page);
    expect(totalAfter).toBeLessThan(totalBefore);
    expect(totalAfter).toBeGreaterThan(0);

    const providers = await page
      .locator("tbody tr td:nth-child(2)")
      .allInnerTexts();
    expect(new Set(providers)).toEqual(new Set(["Stripe"]));
  });

  test("поиск по строке фильтрует и живёт в URL", async ({ page }) => {
    await page.goto("/metrics");
    await expect(rowsOf(page).first()).toBeVisible();

    await page.getByLabel("Search metrics").fill("stripe");
    await page.waitForURL(/search=stripe/);

    const providers = await page
      .locator("tbody tr td:nth-child(2)")
      .allInnerTexts();
    expect(new Set(providers)).toEqual(new Set(["Stripe"]));
  });
});
