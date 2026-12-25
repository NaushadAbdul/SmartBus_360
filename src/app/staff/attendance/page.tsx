import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/utils/ist-date";
import { AttendanceManagementClient } from "@/components/admin/AttendanceManagementClient";
import type { AttendanceSession, Department } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function StaffAttendancePage() {
  const profile = await requireRole(["STAFF", "ADMIN"]);
  if (profile.role !== "ADMIN" && !profile.staff_permissions?.can_view_attendance) {
    redirect("/unauthorized");
  }

  const admin = createSupabaseAdminClient();
  const today = getISTDateString();

  const [
    { data: records },
    { data: scanLogs },
    { data: auditLogs },
    { data: activeStudents },
    { data: departments },
    { data: sessions },
  ] = await Promise.all([
    admin
      .from("attendance")
      .select(
        `
        *,
        student:students(id, student_id, full_name, roll_number, year, section, department_id, department:departments(id, code, name)),
        session:attendance_sessions(id, code, name),
        scanner:profiles!attendance_marked_by_fkey(id, full_name, role)
      `
      )
      .eq("attendance_date", today)
      .order("marked_at", { ascending: false }),
    admin
      .from("scan_logs")
      .select(
        "*, student:students(student_id, full_name, roll_number), scanner:profiles!scan_logs_scanned_by_fkey(full_name)"
      )
      .order("scanned_at", { ascending: false })
      .limit(30),
    admin
      .from("attendance_audit_logs")
      .select(
        "*, student:students(student_id, full_name, roll_number), changer:profiles!attendance_audit_logs_changed_by_fkey(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("students")
      .select("id, student_id, full_name, roll_number, year, section, department_id, department:departments(code, name)")
      .eq("status", "ACTIVE")
      .order("full_name"),
    admin.from("departments").select("*").eq("is_active", true).order("code"),
    admin.from("attendance_sessions").select("*").eq("is_active", true).order("sort_order"),
  ]);

  const canCorrect =
    profile.role === "ADMIN" || Boolean(profile.staff_permissions?.can_correct_attendance);

  return (
    <AttendanceManagementClient
      initialDate={today}
      initialRecords={(records ?? []) as never[]}
      initialScanLogs={(scanLogs ?? []) as never[]}
      initialAuditLogs={(auditLogs ?? []) as never[]}
      activeStudents={(activeStudents ?? []) as never[]}
      departments={(departments ?? []) as Department[]}
      sessions={(sessions ?? []) as AttendanceSession[]}
      canCorrect={canCorrect}
      scannerHref="/staff/scan-attendance"
    />
  );
}
