import { auditLogRepository, buildExportPayload } from "@cyberlearn/db";
import { errorMessage } from "@cyberlearn/lib/logger";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { checkDataExport, extractClientIp, releaseDataExport } from "@/lib/rate-limit";
import { pseudonymize } from "@/lib/pseudonymize";
import { requestLogger } from "@/lib/request-logger";

/** Where the export's certificate links point: this site. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://cyberlearn.fr";

/**
 * The account holder's data, as a JSON download (RGPD art. 20).
 *
 * It does not look at bans: portability is a right a banned account keeps, and
 * /banned offers this download for that reason. The file is built in
 * @cyberlearn/db, where the console builds the same one for a request made to
 * the team.
 */
export async function GET(request: Request): Promise<Response> {
  // getUser() validates the JWT server-side
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rl = await checkDataExport(user.id);
  if (!rl.success) {
    return new Response(JSON.stringify({ error: "rate_limited" }), {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(rl.retryAfterSeconds),
      },
    });
  }

  // Build payload and record the audit row together: if either fails, give back
  // the daily quota so "réessaie" does not meet a 24-hour refusal.
  const rawIp = extractClientIp(request.headers);
  let payload: Awaited<ReturnType<typeof buildExportPayload>>;
  try {
    payload = await buildExportPayload(user.id, { siteUrl: SITE_URL });
    await auditLogRepository.recordEvent({
      actorId: user.id,
      action: "user.data.exported",
      targetType: "User",
      targetId: user.id,
      ipAddress: pseudonymize(rawIp),
    });
  } catch (err) {
    const log = await requestLogger();
    log.error({ scope: "rgpd", err: errorMessage(err) }, "data export failed");
    await releaseDataExport(user.id);
    return new Response(JSON.stringify({ error: "export_failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  const filename = `cyberlearn-export-${String(Date.now())}.json`;
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
