import { expect, test } from "@playwright/test";
import { ADMIN_URL } from "./helpers";

test.describe("Admin console authentication gate and security headers", () => {
  for (const adminPath of ["/dashboard", "/lessons/health", "/users"]) {
    test(`redirects unauthenticated request to ${adminPath} back to /login`, async ({ page }) => {
      test.skip(
        !process.env.PLAYWRIGHT_ADMIN_URL,
        "Set PLAYWRIGHT_ADMIN_URL to verify the admin console gate",
      );
      await page.goto(`${ADMIN_URL}${adminPath}`);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  test("serves strict baseline security headers on admin /login", async ({ request }) => {
    test.skip(
      !process.env.PLAYWRIGHT_ADMIN_URL,
      "Set PLAYWRIGHT_ADMIN_URL to verify the admin console headers",
    );
    const response = await request.get(`${ADMIN_URL}/login`);
    expect(response.status()).toBeLessThan(500);
    const headers = response.headers();
    expect(headers["x-frame-options"]?.toUpperCase()).toBe("DENY");
    expect(headers["x-content-type-options"]?.toLowerCase()).toBe("nosniff");
    expect(headers["content-security-policy"]).toBeTruthy();
  });
});
