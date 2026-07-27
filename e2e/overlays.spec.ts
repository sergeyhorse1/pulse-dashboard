import { expect, test, type Page } from "@playwright/test";

// Клик-снаружи и фокус-трап браузерные: в jsdom они не отрабатывают, поэтому
// живут здесь, а не в юнитах оверлеев.

// Слушатель ⌘K вешается в useEffect, то есть до гидрации нажатие уходит в пустоту.
async function openPalette(page: Page) {
  const search = page.getByPlaceholder("Search pages and actions…");
  await expect(async () => {
    if (!(await search.isVisible())) {
      await page.keyboard.press("ControlOrMeta+k");
    }
    await expect(search).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  return search;
}

test.describe("оверлеи", () => {
  test("клик вне поповера фильтров закрывает его", async ({ page }) => {
    await page.goto("/metrics");

    await page.getByRole("button", { name: /^Filters/ }).click();
    const providersLegend = page.getByText("Providers", { exact: true });
    await expect(providersLegend).toBeVisible();

    await page.getByRole("heading", { name: "Metrics" }).click();
    await expect(providersLegend).toBeHidden();
  });

  test("drawer строки: фокус уходит внутрь, Escape закрывает", async ({
    page,
  }) => {
    await page.goto("/metrics");
    await page
      .getByRole("button", { name: "View snapshot details" })
      .first()
      .click();

    const drawer = page.getByRole("dialog", { name: "Snapshot details" });
    await expect(drawer).toBeVisible();

    const focusState = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        return {
          inDialog: !!el?.closest('[role="dialog"]'),
          behindOverlay: !!el?.closest("table, nav, header"),
        };
      });

    // Фокус в оверлей переносится асинхронно (ленивый чанк drawer'а монтируется
    // после клика), поэтому ждём перенос, а не читаем сразу после появления.
    await expect.poll(async () => (await focusState()).inDialog).toBe(true);

    // Трап держится через focus-guard'ы: транзитом фокус проходит служебный
    // sentinel, но за оверлей (таблица/навигация) не уходит и возвращается внутрь.
    let returnedIntoDialog = false;
    for (let step = 1; step <= 5; step++) {
      await page.keyboard.press("Tab");
      const state = await focusState();
      expect(state.behindOverlay, `фокус ушёл за оверлей на шаге ${step}`).toBe(
        false,
      );
      if (state.inDialog) returnedIntoDialog = true;
    }
    expect(returnedIntoDialog).toBe(true);

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  test("палитра команд: хоткей открывает, Escape закрывает, ввод не залипает", async ({
    page,
  }) => {
    await page.goto("/dashboard");

    const search = await openPalette(page);

    await search.fill("metr");
    await page.keyboard.press("Escape");
    await expect(search).toBeHidden();

    await openPalette(page);
    await expect(search).toHaveValue("");
  });

  test("палитра команд ведёт на выбранную страницу", async ({ page }) => {
    await page.goto("/dashboard");

    const search = await openPalette(page);
    await search.fill("Metrics");
    await page
      .getByRole("option", { name: /Metrics/ })
      .first()
      .click();

    await page.waitForURL("**/metrics");
    await expect(page.getByRole("heading", { name: "Metrics" })).toBeVisible();
  });
});
