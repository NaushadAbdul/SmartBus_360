import { NextRequest, NextResponse } from "next/server";
import {
  DEVICE_COOKIE_NAME,
  claimOrValidateStudentDeviceSession,
  getDeviceCookieOptions,
} from "@/lib/auth/device-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Validates that the current student browser holds the single active device token.
 * If another device holds the session, signs out locally with 409 Conflict.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, mode: "demo" });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.json({ error: "inactive" }, { status: 401 });
  }

  // Only enforce single-device restriction on STUDENT accounts
  if (profile.role !== "STUDENT") {
    return NextResponse.json({ ok: true, role: profile.role });
  }

  const incomingToken = request.cookies.get(DEVICE_COOKIE_NAME)?.value;
  const lockOutcome = await claimOrValidateStudentDeviceSession(
    admin,
    user.id,
    incomingToken,
    { allowClaimIfNull: !incomingToken }
  );

  if (!lockOutcome.allowed) {
    await supabase.auth.signOut({ scope: "local" });
    const blockedRes = NextResponse.json(
      { error: lockOutcome.reason },
      { status: 409 }
    );
    blockedRes.cookies.set(DEVICE_COOKIE_NAME, "", {
      ...getDeviceCookieOptions(0),
      maxAge: 0,
    });
    return blockedRes;
  }

  const response = NextResponse.json({
    ok: true,
    role: "STUDENT",
    schemaReady: lockOutcome.schemaReady,
  });

  if (incomingToken !== lockOutcome.deviceToken) {
    response.cookies.set(
      DEVICE_COOKIE_NAME,
      lockOutcome.deviceToken,
      getDeviceCookieOptions()
    );
  }

  return response;
}
