import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  sanitizePostgrestTerm,
  studentUpdateSchema,
  uuidSchema,
} from "@/lib/validators/schemas";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN", "STAFF"], "can_view_attendance");
  if ("errorResponse" in auth) return auth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid student UUID" }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("students")
    .select(
      `
      *,
      department:departments(*),
      academic_year:academic_years(*),
      barcodes(*)
    `
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  return NextResponse.json({ student: data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid student UUID" }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = studentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const updates = parsed.data;

  // Check uniqueness if student_id, roll_number, or email changed
  const checks: string[] = [];
  if (updates.student_id) checks.push(`student_id.eq.${sanitizePostgrestTerm(updates.student_id)}`);
  if (updates.roll_number) checks.push(`roll_number.eq.${sanitizePostgrestTerm(updates.roll_number)}`);
  if (updates.email) checks.push(`email.eq.${sanitizePostgrestTerm(updates.email)}`);

  if (checks.length > 0) {
    const { data: dupes } = await admin
      .from("students")
      .select("id, student_id, roll_number, email")
      .neq("id", id)
      .or(checks.join(","));

    if (dupes && dupes.length > 0) {
      return NextResponse.json(
        { error: "Student ID, Roll Number, or Email already belongs to another student." },
        { status: 409 }
      );
    }
  }

  const { data: updated, error } = await admin
    .from("students")
    .update({
      ...updates,
      photo_url: updates.photo_url === "" ? null : updates.photo_url,
      date_of_birth: updates.date_of_birth === "" ? null : updates.date_of_birth,
    })
    .eq("id", id)
    .select("*, department:departments(*), academic_year:academic_years(*), barcodes(*)")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Sync profile active status if linked user exists
  if (updated.user_id && updates.status) {
    await admin
      .from("profiles")
      .update({
        is_active: updates.status === "ACTIVE",
        ...(updates.full_name ? { full_name: updates.full_name } : {}),
      })
      .eq("id", updated.user_id);
  }

  return NextResponse.json({ student: updated });
}

/**
 * POST /api/students/[id]
 * Admin action to unlock a student's active single-device lock when they switch
 * phones or clear browser storage without logging out first.
 */
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid student UUID" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: student, error } = await admin
    .from("students")
    .select("id, user_id, full_name")
    .eq("id", id)
    .maybeSingle();

  if (error || !student) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  if (!student.user_id) {
    return NextResponse.json({
      ok: true,
      message: "Student has not signed in to the portal yet; no device lock to clear.",
    });
  }

  const { error: resetErr } = await admin
    .from("profiles")
    .update({
      active_device_token: null,
      active_device_updated_at: new Date().toISOString(),
    })
    .eq("id", student.user_id);

  if (resetErr && !/column .* does not exist/i.test(resetErr.message || "")) {
    return NextResponse.json(
      { error: resetErr.message || "Failed to unlock student device session" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: `Device lock cleared for ${student.full_name}. Student can now log in on a new device.`,
  });
}
