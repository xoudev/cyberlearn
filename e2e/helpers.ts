import type { Page } from "@playwright/test";

export const WEB_URL = process.env.PLAYWRIGHT_WEB_URL ?? "http://localhost:3000";
export const ADMIN_URL = process.env.PLAYWRIGHT_ADMIN_URL ?? "http://localhost:3001";

export interface E2ECredentials {
  email: string;
  password: string;
}

export function learnerCredentials(): E2ECredentials | null {
  const email = process.env.E2E_USER_EMAIL?.trim();
  const password = process.env.E2E_USER_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}

/**
 * Signs in through the real /login form so middleware cookies and CSRF
 * headers match a standard learner session.
 */
export async function signInAsLearner(page: Page, creds: E2ECredentials): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).fill(creds.email);
  await page.getByLabel(/mot de passe/i).fill(creds.password);
  await page.getByRole("button", { name: /se connecter/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });
}
