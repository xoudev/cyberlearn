import { NextResponse } from "next/server";
import { z } from "zod";
import { banRepository, certificateRepository } from "@cyberlearn/db";
import { createSupabaseAdminClient } from "@cyberlearn/db/supabase/admin";
import { needsMfaStep } from "@/lib/auth/password-flow";
import { certificateFilename } from "@/lib/certificates/filename";
import { checkCertificateDownload } from "@/lib/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";

import { requestLogger } from "@/lib/request-logger";

const BUCKET = "certificates";
const SIGNED_TTL = 60; // 60 seconds - short-lived to limit forwarding window

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  // The id column is a uuid: anything else made Postgres throw, answered 500.
  const parsed = z.guid().safeParse((await params).id);
  if (!parsed.success) return new Response(null, { status: 404 });
  const id = parsed.data;

  // getUser() validates the JWT server-side; getSession() only reads the cookie
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 404 });
  if (needsMfaStep(await supabase.auth.mfa.getAuthenticatorAssuranceLevel())) {
    return new Response(null, { status: 404 });
  }
  if (await banRepository.findActive(user.id)) return new Response(null, { status: 404 });

  const limit = await checkCertificateDownload(user.id);
  if (!limit.success) {
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }

  // Ownership + revocation checked in a single query - no sequential disclosure
  const cert = await certificateRepository.findDownloadable(id, user.id);

  if (!cert || cert.pdfStorageKey === "pending") {
    const log = await requestLogger();
    log.warn(
      { scope: "certificates/download", certId: id, actorId: user.id },
      "not found or pending",
    );
    return new Response(null, { status: 404 });
  }

  const filename = certificateFilename(cert.path.title);

  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient.storage
    .from(BUCKET)
    .createSignedUrl(cert.pdfStorageKey, SIGNED_TTL, { download: filename });

  if (!data) {
    const log = await requestLogger();
    log.error(
      { scope: "certificates/download", certId: id, err: error.message },
      "signed url error",
    );
    return new Response(null, { status: 500 });
  }

  const redirect = NextResponse.redirect(data.signedUrl);
  redirect.headers.set("Cache-Control", "private, no-store");
  redirect.headers.set("Referrer-Policy", "no-referrer");
  return redirect;
}
