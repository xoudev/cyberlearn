import { createHash } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { createSupabaseServerClient } from "@cyberlearn/db/supabase/server";
import { accountDeletionRepository, deleteAccount } from "@cyberlearn/db";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { errorMessage } from "@cyberlearn/lib/logger";
import { extractClientIp } from "@/lib/rate-limit";
import { requestLogger } from "@/lib/request-logger";

// base64url alphabet only - rejects any value that can't be a valid token
const tokenParamSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+$/);

/**
 * Showing the confirmation page is the only thing a link click may do.
 * Deleting an account is irreversible, so it must not ride on a GET: mail
 * clients, security scanners and link prefetchers follow links on their own,
 * which silently destroyed accounts. The destructive step is POST below,
 * reached from a form the account holder actually submits.
 */
function noStoreRedirect(url: URL, status?: number): NextResponse {
  const res =
    status === undefined ? NextResponse.redirect(url) : NextResponse.redirect(url, status);
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

export function GET(request: NextRequest): NextResponse {
  const origin = new URL(request.url).origin;
  const rawToken = request.nextUrl.searchParams.get("token");

  if (!rawToken) {
    return noStoreRedirect(new URL("/account/delete/error?reason=missing", origin));
  }
  if (!tokenParamSchema.safeParse(rawToken).success) {
    return noStoreRedirect(new URL("/account/delete/error?reason=invalid", origin));
  }

  const confirmPage = new URL("/account/delete/confirm", origin);
  confirmPage.searchParams.set("token", rawToken);
  return noStoreRedirect(confirmPage);
}

/** The confirmation page submits a form; the query string stays supported. */
async function readToken(request: NextRequest): Promise<string | undefined> {
  const fromQuery = request.nextUrl.searchParams.get("token");
  if (fromQuery) return fromQuery;
  // formData() throws outright on a non-form content type.
  const contentType = request.headers.get("content-type") ?? "";
  if (!/form-data|x-www-form-urlencoded/.test(contentType)) return undefined;
  try {
    const value = (await request.formData()).get("token");
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const origin = new URL(request.url).origin;
  const rawToken = await readToken(request);

  if (!rawToken) {
    return noStoreRedirect(new URL("/account/delete/error?reason=missing", origin), 303);
  }

  const parsed = tokenParamSchema.safeParse(rawToken);
  if (!parsed.success) {
    return noStoreRedirect(new URL("/account/delete/error?reason=invalid", origin), 303);
  }

  const tokenHash = createHash("sha256").update(parsed.data).digest("hex");

  const now = new Date();
  const record = await accountDeletionRepository.findByTokenHash(tokenHash);

  if (!record) {
    return noStoreRedirect(new URL("/account/delete/error?reason=invalid", origin), 303);
  }
  if (record.expiresAt < now) {
    return noStoreRedirect(new URL("/account/delete/error?reason=expired", origin), 303);
  }
  if (record.usedAt !== null) {
    return noStoreRedirect(new URL("/account/delete/error?reason=used", origin), 303);
  }

  // Atomic consume: two concurrent POSTs cannot both run deleteAccount.
  const consumed = await accountDeletionRepository.consumeToken(record.id, now);
  if (!consumed) {
    return noStoreRedirect(new URL("/account/delete/error?reason=used", origin), 303);
  }

  const rawIp = extractClientIp(request.headers);
  const rawUserAgent = request.headers.get("user-agent") ?? "";

  // deleteAccount owns app data, files, and the auth identity, so the console's
  // delete button cannot erase a different amount than this route does.
  let summary;
  try {
    summary = await deleteAccount(record.userId, {
      ip: rawIp,
      userAgent: rawUserAgent,
      onCleanupError: (area, error, context) => {
        Sentry.captureException(error, { tags: { area }, extra: context });
      },
    });
  } catch (err) {
    const log = await requestLogger();
    log.error({ scope: "delete/confirm", err: errorMessage(err) }, "deleteAccount failed");
    return noStoreRedirect(new URL("/account/delete/error?reason=internal", origin), 303);
  }

  // deleteAccount has already written the audit row and reported it; an auth
  // identity that survived erasure is surfaced explicitly to the user.
  if (!summary.authIdentityDeleted) {
    return noStoreRedirect(
      new URL("/account/delete/error?reason=auth_cleanup_failed", origin),
      303,
    );
  }

  // Wipe session cookies so the deleted user cannot keep browsing.
  try {
    const cookieStore = await cookies();
    const supabase = createSupabaseServerClient({
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        for (const { name, value, options } of toSet) {
          cookieStore.set(name, value, options);
        }
      },
    });
    await supabase.auth.signOut();
  } catch {
    // Non-fatal: the account is already deleted
  }

  return noStoreRedirect(new URL("/account/delete/success", origin), 303);
}
