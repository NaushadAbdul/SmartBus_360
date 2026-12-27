import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import {
  DEVICE_COOKIE_NAME,
  getDeviceCookieOptions,
} from "@/lib/auth/device-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureStudentOnboarding } from "@/lib/auth/student-onboarding";

function getPublicOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = getPublicOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeErr) {
      return NextResponse.redirect(
        `${origin}/login?error=oauth-failed&msg=${encodeURIComponent(exchangeErr.message)}`
      );
    }
  } else if (tokenHash && type) {
    const { error: otpErr } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (otpErr) {
      return NextResponse.redirect(
        `${origin}/login?error=verification-failed&msg=${encodeURIComponent(otpErr.message)}`
      );
    }
  } else {
    return NextResponse.redirect(`${origin}/login?error=oauth-failed`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.redirect(`${origin}/login?error=oauth-failed`);
  }

  const incomingDeviceToken = request.cookies.get(DEVICE_COOKIE_NAME)?.value;
  const admin = createSupabaseAdminClient();
  const outcome = await ensureStudentOnboarding(admin, user, incomingDeviceToken);

  if (!outcome.ok) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.redirect(`${origin}/login?error=${outcome.errorCode}`);
  }

  if (outcome.role === "ADMIN") {
    return NextResponse.redirect(`${origin}/admin/dashboard`);
  }
  if (outcome.role === "STAFF") {
    return NextResponse.redirect(`${origin}/staff/dashboard`);
  }
  if (outcome.role === "DRIVER") {
    return NextResponse.redirect(`${origin}/driver/bus-tracker`);
  }

  const response = NextResponse.redirect(`${origin}/student/dashboard`);
  if (outcome.deviceToken) {
    response.cookies.set(
      DEVICE_COOKIE_NAME,
      outcome.deviceToken,
      getDeviceCookieOptions()
    );
  }
  return response;
}
