import { expect, test as setup } from "@playwright/test";

import { STORAGE_STATE } from "../playwright.config";

setup("demo-вход ведёт на дашборд", async ({ page }) => {
  await page.goto("/login");

  await page
    .getByRole("button", { name: "Continue with demo account" })
    .click();

  await page.waitForURL("**/dashboard", { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.context().storageState({ path: STORAGE_STATE });
});
