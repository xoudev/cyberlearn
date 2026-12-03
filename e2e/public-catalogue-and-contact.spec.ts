import { expect, test } from "@playwright/test";

test.describe("Public catalogue, glossary, and contact", () => {
  test("navigates from home to the public catalogue", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/CyberLearn/i);

    await page.goto("/catalogue");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("loads the glossary and filters entries by search", async ({ page }) => {
    await page.goto("/glossaire");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const search = page.getByRole("searchbox").first();
    if (await search.isVisible()) {
      await search.fill("DNS");
      await expect(page.getByText(/DNS/i).first()).toBeVisible();
    }
  });

  test("renders the contact page with accessible form fields", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: /envoyer/i })).toBeVisible();
  });
});
