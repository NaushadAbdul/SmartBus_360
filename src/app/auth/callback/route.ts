import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isInstitutionalStudentEmail } from "@/lib/validators/schemas";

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
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=oauth-failed`);
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const admin = createSupabaseAdminClient();

  // Check if user already has a profile (ADMIN / STAFF / STUDENT)
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existingProfile) {
    if (!existingProfile.is_active) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=account-disabled`);
    }

    if (existingProfile.role === "ADMIN") {
      return NextResponse.redirect(`${origin}/admin/dashboard`);
    }
    if (existingProfile.role === "STAFF") {
      return NextResponse.redirect(`${origin}/staff/dashboard`);
    }

    // Student role: strictly require @amritasai.org.in and verified email
    if (!isInstitutionalStudentEmail(normalizedEmail)) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=personal-account-blocked`);
    }

    if (!user.email_confirmed_at) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=unverified-email`);
    }

    return NextResponse.redirect(`${origin}/student/dashboard`);
  }

  // New OAuth sign-in without an existing ADMIN/STAFF profile -> treat as Student onboarding
  if (!isInstitutionalStudentEmail(normalizedEmail)) {
    await supabase.auth.signOut();
    // Clean up unauthorized personal Google Auth record so personal accounts aren't retained
    await admin.auth.admin.deleteUser(user.id).catch(() => null);
    return NextResponse.redirect(`${origin}/login?error=personal-account-blocked`);
  }

  if (!user.email_confirmed_at) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=unverified-email`);
  }

  // Check if an Admin pre-registered a student record with this @amritasai.org.in email
  const { data: matchedStudent } = await admin
    .from("students")
    .select("id, full_name, status, user_id")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (!matchedStudent) {
    await supabase.auth.signOut();
    await admin.auth.admin.deleteUser(user.id).catch(() => null);
    return NextResponse.redirect(`${origin}/login?error=student-not-registered`);
  }

  if (matchedStudent.status !== "ACTIVE") {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=account-disabled`);
  }

  // Create STUDENT profile & link to student record
  const fullName =
    matchedStudent.full_name ||
    (user.user_metadata?.full_name as string) ||
    normalizedEmail.split("@")[0];

  const { error: profErr } = await admin.from("profiles").insert({
    id: user.id,
    email: normalizedEmail,
    full_name: fullName,
    role: "STUDENT",
    is_active: true,
  });

  if (profErr) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=oauth-failed`);
  }

  await admin
    .from("students")
    .update({ user_id: user.id })
    .eq("id", matchedStudent.id);

  return NextResponse.redirect(`${origin}/student/dashboard`);
}
