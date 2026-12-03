import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import type { EmailOtpType } from "@supabase/supabase-js";
import { authRedirectSchema } from "@cyberlearn/types";
import { createSupabaseServerClient } from "@cyberlearn/db/supabase/server";
import { resolveUserPostSignInRoute } from "@/lib/auth/password-flow";
import {
  RECOVERY_GRANT_COOKIE,
  RECOVERY_GRANT_MAX_AGE_SECONDS,
  issueRecoveryGrant,
} from "@/lib/auth/recovery-grant";

function noStoreRedirect(url: URL): NextResponse {
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
]);

function parseOtpType(value: string | null): EmailOtpType | null {
  // EmailOtpType admits any string since supabase-js 2.119 (`| (string & {})`),
  // so the type no longer narrows anything: the Set is what keeps this route
  // to the five types the e-mail hook sends.
  return value !== null && EMAIL_OTP_TYPES.has(value) ? value : null;
}

/**
 * Verifies Supabase email OTP tokens (signup, recovery, magic link, ...) carried
 * by the custom Resend email hook. The link ships `token_hash` + `type`, which we
 * exchange for a session server-side via `verifyOtp` - no PKCE `code_verifier`
 * and no URL fragment involved, so it works even when the link is opened in a
 * different browser or device (e.g. a reset requested from the mobile app that
 * lands on the web). Recovery sessions are routed straight to the reset form;
 * the reset page and the `updatePassword` action re-check the session and MFA.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = parseOtpType(searchParams.get("type"));
  const requestedRoute =
    authRedirectSchema.safeParse(searchParams.get("next") ?? "/dashboard").data ?? "/dashboard";

  // No rate limit here: the token is single-use and verifyOtp refuses a wrong
  // one, while a per-IP budget made a class clicking its confirmation links
  // from the school's one address lock each other out.
  if (!tokenHash || !type) {
    return noStoreRedirect(new URL("/login?error=missing_token", origin));
  }

  const cookieStore = await cookies();
  const supabase = createSupabaseServerClient({
    getAll: () => cookieStore.getAll(),
    setAll: (toSet) => {
      toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
    },
  });

  const { error: verifyError } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (verifyError) {
    // A spent or lapsed reset link is not a sign-in link: /login says so, and
    // offers a new one.
    const code = type === "recovery" ? "recovery_expired" : "auth_failed";
    return noStoreRedirect(new URL(`/login?error=${code}`, origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return noStoreRedirect(new URL("/login?error=no_user", origin));
  }

  // Password recovery always lands on the reset form regardless of onboarding
  // state - the recovery session only unlocks a single password update.
  if (type === "recovery") {
    const response = noStoreRedirect(new URL("/reset-password", origin));
    // Signed, user-bound grant marking this session as opened through an emailed
    // recovery link. updatePassword verifies the signature against user.id.
    response.cookies.set(RECOVERY_GRANT_COOKIE, issueRecoveryGrant(user.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: RECOVERY_GRANT_MAX_AGE_SECONDS,
    });
    return response;
  }

  try {
    const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const redirectTo = await resolveUserPostSignInRoute(assurance, user, requestedRoute);
    return noStoreRedirect(new URL(redirectTo, origin));
  } catch (profileError) {
    Sentry.captureException(profileError, { tags: { area: "auth.profile-sync" } });
    await supabase.auth.signOut({ scope: "local" });
    return noStoreRedirect(new URL("/login?error=profile_sync_failed", origin));
  }
}
