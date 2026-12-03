import { userRepository } from "@cyberlearn/db";
import { type NextRequest, NextResponse } from "next/server";
import { checkAccountDeletionRequest, extractClientIp } from "@/lib/rate-limit";
import { requestDeletion } from "@/lib/rgpd/request-deletion";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const ERROR_STATUS: Record<string, number> = {
  email_failed: 502,
  internal: 500,
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  // getUser() validates the JWT server-side (no network shortcut)
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const rl = await checkAccountDeletionRequest(user.id);
  if (!rl.success) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const dbUser = await userRepository.findDeletionContact(user.id);
  if (!dbUser) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "";

  const result = await requestDeletion(
    { id: user.id, email: dbUser.email, displayName: dbUser.displayName },
    { ip, userAgent },
  );

  if (!result.success) {
    return NextResponse.json(
      { error: result.error },
      { status: ERROR_STATUS[result.error] ?? 500 },
    );
  }

  return NextResponse.json({ message: "Email de confirmation envoyé." }, { status: 202 });
}
