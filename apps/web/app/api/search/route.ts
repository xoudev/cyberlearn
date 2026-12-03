import { getActiveBan, getRequestUser } from "@/lib/auth";
import { needsMfaStep } from "@/lib/auth/password-flow";
import { checkSearch } from "@/lib/rate-limit";
import { searchFor } from "@/lib/search/run";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Global search endpoint called by the navbar search box (debounced).
 * Signed-in, MFA-verified, non-banned only; private, no-store because results include private notes.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await getRequestUser();
  if (!user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = await getSupabaseServerClient();
  if (needsMfaStep(await supabase.auth.mfa.getAuthenticatorAssuranceLevel())) {
    return Response.json({ error: "mfa_required" }, { status: 403 });
  }
  if (await getActiveBan()) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const limit = await checkSearch(user.id);
  if (!limit.success) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const groups = await searchFor(user.id, new URL(request.url).searchParams.get("q"));
  return Response.json({ groups }, { headers: { "Cache-Control": "private, no-store" } });
}
