import { expect, test } from "@playwright/test";

// Сессию из setup-проекта гасим намеренно: проверяем путь посетителя по ссылке
// из README, у которого куки нет.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("лендинг", () => {
  test("с корня кликом доходим до демо-входа", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: "Pulse" }),
    ).toBeVisible();
    await expect(page.getByText(/read-only/i)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "View source" }),
    ).toHaveAttribute("href", /github\.com/);

    await page.getByRole("link", { name: "Open the demo" }).click();

    await page.waitForURL("**/login");
    await expect(
      page.getByRole("button", { name: "Continue with demo account" }),
    ).toBeVisible();
  });
});
