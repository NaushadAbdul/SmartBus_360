import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  DEVICE_COOKIE_NAME,
  getDeviceCookieOptions,
  releaseStudentDeviceSession,
} from "@/lib/auth/device-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function POST() {
  const cookieStore = await cookies();
  const incomingDeviceToken = cookieStore.get(DEVICE_COOKIE_NAME)?.value;

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      await releaseStudentDeviceSession(
        createSupabaseAdminClient(),
        user.id,
        incomingDeviceToken
      );
    }

    await supabase.auth.signOut({ scope: "local" });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(DEVICE_COOKIE_NAME, "", {
    ...getDeviceCookieOptions(0),
    maxAge: 0,
  });
  return response;
}
