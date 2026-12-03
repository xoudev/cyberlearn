import { expect, test } from "@playwright/test";
import { learnerCredentials, signInAsLearner } from "./helpers";

test.describe("Authentication and route protection", () => {
  for (const protectedPath of ["/dashboard", "/profile", "/notes"]) {
    test(`redirects unauthenticated visitor from ${protectedPath} to /login`, async ({ page }) => {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  test("renders the login form and rejects invalid credentials cleanly", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel(/e-?mail/i)).toBeVisible();
    await expect(page.getByLabel(/mot de passe/i)).toBeVisible();

    await page.getByLabel(/e-?mail/i).fill("invalid-e2e-check@example.invalid");
    await page.getByLabel(/mot de passe/i).fill("wrong-password-value");
    await page.getByRole("button", { name: /se connecter/i }).click();

    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 10_000 });
  });

  test("signs in a learner and reaches dashboard or MFA gate", async ({ page }) => {
    const creds = learnerCredentials();
    test.skip(!creds, "Set E2E_USER_EMAIL and E2E_USER_PASSWORD to run authenticated tests");
    if (!creds) return;

    await signInAsLearner(page, creds);
    await expect(page).toHaveURL(/\/(dashboard|mfa)/);
  });
});
