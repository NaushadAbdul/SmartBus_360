import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/utils/ist-date";
import { tracedApiHandler } from "@/lib/observability/telemetry";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

export async function GET(request: NextRequest) {
  return tracedApiHandler("api.attendance.get", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF"], "can_view_attendance");
    if ("errorResponse" in auth) return auth.errorResponse;

    const admin = createSupabaseAdminClient();
    const { searchParams } = request.nextUrl;
    const date = searchParams.get("date") || getISTDateString();
    const sessionId = searchParams.get("session_id") || "";
    const departmentId = searchParams.get("department_id") || "";
    const status = searchParams.get("status") || "";

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit")) || 50));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let attQuery = admin
      .from("attendance")
      .select(
        `
        *,
        student:students(
          id, student_id, full_name, roll_number, year, semester, section, photo_url, department_id,
          department:departments(id, code, name)
        ),
        session:attendance_sessions(id, code, name),
        scanner:profiles!attendance_marked_by_fkey(id, full_name, role)
      `,
        { count: "exact" }
      )
      .eq("attendance_date", date)
      .order("marked_at", { ascending: false })
      .range(from, to);

    if (sessionId) attQuery = attQuery.eq("session_id", sessionId);
    if (status) attQuery = attQuery.eq("status", status);

    const [{ data: records, count, error }, { data: scanLogs }, { data: auditLogs }] =
      await supabaseBreaker.execute(async () => {
        return await Promise.all([
          attQuery,
          admin
            .from("scan_logs")
            .select(
              "*, student:students(student_id, full_name, roll_number), scanner:profiles!scan_logs_scanned_by_fkey(full_name)"
            )
            .order("scanned_at", { ascending: false })
            .limit(40),
          admin
            .from("attendance_audit_logs")
            .select(
              "*, student:students(student_id, full_name, roll_number), changer:profiles!attendance_audit_logs_changed_by_fkey(full_name)"
            )
            .order("created_at", { ascending: false })
            .limit(40),
        ]);
      }, 8000);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const filteredRecords = (records ?? []).filter((r) => {
      if (!departmentId) return true;
      const stu = r.student as { department_id?: string } | null;
      return stu?.department_id === departmentId;
    });

    const total = count ?? filteredRecords.length;
    return NextResponse.json({
      date,
      records: filteredRecords,
      scanLogs: scanLogs ?? [],
      auditLogs: auditLogs ?? [],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  });
}
