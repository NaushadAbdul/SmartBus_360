import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { manualAttendanceSchema } from "@/lib/validators/schemas";

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN", "STAFF"], "can_correct_attendance");
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const parsed = manualAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { student_id, attendance_date, session_id, status, reason } = parsed.data;
  const admin = createSupabaseAdminClient();

  // Verify student exists and is active
  const { data: student } = await admin
    .from("students")
    .select("id, status")
    .eq("id", student_id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }
  if (student.status !== "ACTIVE" && status === "PRESENT") {
    return NextResponse.json(
      { error: "Cannot mark an inactive student PRESENT." },
      { status: 400 }
    );
  }

  // Check existing record for audit diff
  const { data: existing } = await admin
    .from("attendance")
    .select("id, status")
    .eq("student_id", student_id)
    .eq("attendance_date", attendance_date)
    .eq("session_id", session_id)
    .maybeSingle();

  const { data: upserted, error: upsertErr } = await admin
    .from("attendance")
    .upsert(
      {
        student_id,
        attendance_date,
        session_id,
        status,
        marked_by: auth.profile.id,
        marked_at: new Date().toISOString(),
        source: "MANUAL_ADMIN",
      },
      { onConflict: "student_id,attendance_date,session_id" }
    )
    .select("*")
    .single();

  if (upsertErr || !upserted) {
    return NextResponse.json(
      { error: upsertErr?.message || "Failed to save attendance" },
      { status: 500 }
    );
  }

  // Mandatory audit log
  await admin.from("attendance_audit_logs").insert({
    attendance_id: upserted.id,
    student_id,
    attendance_date,
    session_id,
    previous_status: existing?.status ?? null,
    new_status: status,
    changed_by: auth.profile.id,
    change_reason: reason,
  });

  return NextResponse.json({ attendance: upserted });
}
