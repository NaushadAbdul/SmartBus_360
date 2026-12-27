import { NextRequest, NextResponse } from "next/server";
import {
  DEVICE_COOKIE_NAME,
  getDeviceCookieOptions,
} from "@/lib/auth/device-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureStudentOnboarding } from "@/lib/auth/student-onboarding";

/**
 * Ensures an authenticated @amritasai.org.in student session has a linked
 * profile, student record, and Code 128 barcode without manual admin entry.
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const incomingDeviceToken = request.cookies.get(DEVICE_COOKIE_NAME)?.value;
  const admin = createSupabaseAdminClient();
  const outcome = await ensureStudentOnboarding(admin, user, incomingDeviceToken);

  if (!outcome.ok) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.json({ error: outcome.errorCode }, { status: 403 });
  }

  const response = NextResponse.json({
    role: outcome.role,
    created: outcome.created ?? false,
  });

  if (outcome.deviceToken) {
    response.cookies.set(
      DEVICE_COOKIE_NAME,
      outcome.deviceToken,
      getDeviceCookieOptions()
    );
  }

  return response;
}
