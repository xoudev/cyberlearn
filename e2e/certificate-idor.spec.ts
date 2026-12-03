import { expect, test } from "@playwright/test";

test.describe("Certificate verification and IDOR guards", () => {
  test("rejects unauthenticated certificate PDF download with 401", async ({ request }) => {
    const response = await request.get(
      "/api/certificates/00000000-0000-0000-0000-000000000000/download",
    );
    expect(response.status()).toBe(401);
  });

  test("rejects malformed certificate download IDs without a 500 error", async ({ request }) => {
    const response = await request.get("/api/certificates/not-a-valid-id/download");
    expect([400, 401, 404]).toContain(response.status());
  });

  test("handles unknown public certificate verification IDs safely", async ({ page }) => {
    const response = await page.goto("/verify/nonexistent-certificate-id-e2e");
    expect(response?.status()).not.toBe(500);
    await expect(page.locator("body")).not.toContainText(/prisma|stack trace|postgresql/i);
  });
});
