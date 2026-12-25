import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureStudentOnboarding } from "@/lib/auth/student-onboarding";

/**
 * Ensures an authenticated @amritasai.org.in student session has a linked
 * profile, student record, and Code 128 barcode without manual admin entry.
 */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const outcome = await ensureStudentOnboarding(admin, user);

  if (!outcome.ok) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: outcome.errorCode }, { status: 403 });
  }

  return NextResponse.json({
    role: outcome.role,
    created: outcome.created ?? false,
  });
}
