import { expect, test } from "@playwright/test";
import { learnerCredentials, signInAsLearner } from "./helpers";

test.describe("Lesson reading comfort and keyboard shortcuts", () => {
  test("persists reading comfort settings and opens the shortcuts help modal", async ({ page }) => {
    const creds = learnerCredentials();
    test.skip(!creds, "Set E2E_USER_EMAIL and E2E_USER_PASSWORD to run lesson E2E tests");
    if (!creds) return;

    await signInAsLearner(page, creds);

    const slug = process.env.E2E_LESSON_SLUG?.trim();
    if (slug) {
      await page.goto(`/lessons/${slug}`);
    } else {
      await page.goto("/lessons");
      const firstLesson = page.locator('a[href^="/lessons/"]').first();
      await firstLesson.click();
    }

    await expect(page.locator("article.lesson-content")).toBeVisible({ timeout: 15_000 });

    const lectureButton = page.getByRole("button", { name: /confort de lecture/i });
    await lectureButton.click();
    await page.getByRole("button", { name: "L", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-reading-size", "lg");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-reading-size", "lg");

    await page.keyboard.press("?");
    const dialog = page.getByRole("dialog", { name: /raccourcis clavier/i });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  });
});
