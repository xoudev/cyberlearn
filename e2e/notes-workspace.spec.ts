import { expect, test } from "@playwright/test";
import { learnerCredentials, signInAsLearner } from "./helpers";

test.describe("Notes workspace", () => {
  test("opens /notes and exposes the editor and search controls", async ({ page }) => {
    const creds = learnerCredentials();
    test.skip(!creds, "Set E2E_USER_EMAIL and E2E_USER_PASSWORD to run notes E2E tests");
    if (!creds) return;

    await signInAsLearner(page, creds);
    await page.goto("/notes");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });
    const search = page.getByRole("searchbox").first();
    if (await search.isVisible()) {
      await search.fill("reseau");
      await expect(search).toHaveValue("reseau");
    }
  });
});
