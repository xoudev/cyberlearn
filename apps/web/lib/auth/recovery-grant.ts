import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed marker dropped by /auth/confirm when a session is opened through an
 * emailed password-recovery link.
 *
 * Setting a new password without proving the old one is legitimate only right
 * after clicking that link, and only for the account it was issued to. Binding
 * the grant to `userId` and signing it with HMAC-SHA256 stops a caller holding
 * a stolen session cookie from forging `cl-pwd-recovery=1` and bypassing
 * current-password verification.
 */
export const RECOVERY_GRANT_COOKIE = "cl-pwd-recovery";

/** Long enough to fill the reset form, short enough not to linger. */
export const RECOVERY_GRANT_MAX_AGE_SECONDS = 15 * 60;

/**
 * What /reset-password says once the grant is gone: the form cannot ask for
 * the current password, which is the one that was forgotten, so the way on is
 * a new link. The app says the same with its code (RECOVERY_COPY.expired).
 */
export const RECOVERY_EXPIRED_MESSAGE =
  "Le délai de 15 minutes pour choisir un nouveau mot de passe est passé. Demande un nouveau lien de réinitialisation.";

const SIGNING_CONTEXT = "cyberlearn:recovery-grant:v1:";

function signingSecret(): string | null {
  const configured =
    process.env.SUPABASE_HOOK_SECRET ??
    process.env.IP_SALT ??
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "test") return "test-only-recovery-grant-secret-32b";
  return null;
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", `${SIGNING_CONTEXT}${secret}`).update(payload).digest("base64url");
}

/** Issues a signed, user-bound recovery grant cookie value valid for 15 minutes. */
export function issueRecoveryGrant(
  userId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const secret = signingSecret();
  if (!secret) {
    throw new Error("Missing server signing secret for recovery grant");
  }
  const exp = nowSeconds + RECOVERY_GRANT_MAX_AGE_SECONDS;
  const payload = `${userId}.${String(exp)}`;
  const sig = signPayload(payload, secret);
  return `${payload}.${sig}`;
}

/** Whether the request carries a valid, unexpired recovery grant issued for `userId`. */
export function hasRecoveryGrant(
  cookies: {
    get: (name: string) => { value: string } | undefined;
  },
  userId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const raw = cookies.get(RECOVERY_GRANT_COOKIE)?.value;
  if (!raw || !userId) return false;
  const secret = signingSecret();
  if (!secret) return false;

  const parts = raw.split(".");
  if (parts.length !== 3) return false;
  const [cookieUserId, expRaw, providedSig] = parts;
  if (!cookieUserId || !expRaw || !providedSig) return false;
  if (cookieUserId !== userId) return false;

  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || exp <= nowSeconds) return false;
  if (exp - nowSeconds > RECOVERY_GRANT_MAX_AGE_SECONDS + 60) return false;

  const expectedSig = signPayload(`${cookieUserId}.${expRaw}`, secret);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
