import { expect, test } from "@playwright/test";

test.describe("magic link при отказе доставки", () => {
  test("отказ рисуется в форме, а не системной страницей Auth.js", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(
      page.getByText("Email sign-in is switched off on this demo"),
    ).toBeVisible();

    await page.getByPlaceholder("you@example.com").fill("visitor@example.com");
    await page.getByRole("button", { name: "Send magic link" }).click();

    const failure = page.getByText("Use the demo account below to sign in.");
    await expect(failure).toBeVisible();
    await expect(failure).toHaveRole("alert");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("системная страница ошибки уводит на нашу", async ({ page }) => {
    await page.goto("/api/auth/error?error=Configuration");

    await expect(page).toHaveURL(/\/auth\/error/);
    await expect(
      page.getByRole("heading", { name: /couldn't sign you in/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to sign in" }),
    ).toBeVisible();
  });
});
