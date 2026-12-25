import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/utils/ist-date";
import { MONTH_NAMES } from "@/lib/attendance/register-engine";
import { cacheThrough } from "@/lib/cache/redis";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

export interface AdminDashboardMetrics {
  todayDate: string;
  totalStudents: number;
  activeStudents: number;
  todayPresent: number;
  todayAbsent: number;
  todayPercentage: number;
  departments: {
    id: string;
    code: string;
    name: string;
    totalStudents: number;
    activeStudents: number;
    todayPresent: number;
    attendancePct: number;
  }[];
  monthlyTrends: {
    month: string;
    presentCount: number;
    absentCount: number;
    attendancePct: number;
  }[];
  recentRegistrations: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    department_code: string;
    year: number;
    section: string;
    status: string;
    created_at: string;
  }[];
  recentScans: {
    id: string;
    barcode_value: string;
    result: string;
    failure_reason: string | null;
    scanned_at: string;
    student_name: string | null;
    student_code: string | null;
  }[];
  recentAttendance: {
    id: string;
    attendance_date: string;
    marked_at: string;
    status: string;
    source: string;
    student_name: string;
    student_code: string;
    roll_number: string;
    department_code: string;
    session_name: string;
  }[];
}

export async function getAdminDashboardMetrics(
  departmentFilter?: string
): Promise<AdminDashboardMetrics> {
  const todayDate = getISTDateString();
  const cacheKey = `cache:admin-dashboard:${todayDate}:${departmentFilter || "ALL"}`;

  return cacheThrough(cacheKey, 25, async () => {
    const admin = createSupabaseAdminClient();
    const currentYear = Number(todayDate.slice(0, 4));
    const yearStart = `${currentYear}-01-01`;
    const yearEnd = `${currentYear}-12-31`;

    const [
      { data: departments },
      { data: students },
      { data: todayAttendance },
      { data: yearAttendance },
      { data: recentRegs },
      { data: recentScans },
      { data: recentAtt },
    ] = await supabaseBreaker.execute(async () => {
      return await Promise.all([
        admin.from("departments").select("id, code, name").eq("is_active", true).order("code"),
        admin
          .from("students")
          .select("id, student_id, full_name, roll_number, department_id, year, section, status, created_at"),
        admin
          .from("attendance")
          .select("student_id, status")
          .eq("attendance_date", todayDate),
        admin
          .from("attendance")
          .select("attendance_date, status, student_id")
          .gte("attendance_date", yearStart)
          .lte("attendance_date", yearEnd),
        admin
          .from("students")
          .select("id, student_id, full_name, roll_number, year, section, status, created_at, departments(code)")
          .order("created_at", { ascending: false })
          .limit(6),
        admin
          .from("scan_logs")
          .select("id, barcode_value, result, failure_reason, scanned_at, students(full_name, student_id)")
          .order("scanned_at", { ascending: false })
          .limit(8),
        admin
          .from("attendance")
          .select("id, attendance_date, marked_at, status, source, students(full_name, student_id, roll_number, departments(code)), attendance_sessions(name)")
          .order("marked_at", { ascending: false })
          .limit(8),
      ]);
    }, 8000);

  const allStudents = students ?? [];
  const filteredStudents = departmentFilter
    ? allStudents.filter((s) => s.department_id === departmentFilter)
    : allStudents;

  const activeStudentSet = new Set(
    filteredStudents.filter((s) => s.status === "ACTIVE").map((s) => s.id)
  );

  const todayPresentIds = new Set<string>();
  const todayExplicitAbsentIds = new Set<string>();
  for (const row of todayAttendance ?? []) {
    if (!activeStudentSet.has(row.student_id)) continue;
    if (row.status === "PRESENT") todayPresentIds.add(row.student_id);
    if (row.status === "ABSENT") todayExplicitAbsentIds.add(row.student_id);
  }

  const totalStudents = filteredStudents.length;
  const activeStudents = activeStudentSet.size;
  const todayPresent = todayPresentIds.size;
  const todayAbsent = Math.max(0, activeStudents - todayPresent);
  const todayPercentage =
    activeStudents === 0
      ? 0
      : Number(((todayPresent / activeStudents) * 100).toFixed(1));

  // Department-wise summary
  const allPresentToday = new Set(
    (todayAttendance ?? []).filter((r) => r.status === "PRESENT").map((r) => r.student_id)
  );

  const departmentStats = (departments ?? []).map((dept) => {
    const deptStudents = allStudents.filter((s) => s.department_id === dept.id);
    const deptActive = deptStudents.filter((s) => s.status === "ACTIVE");
    const deptPresent = deptActive.filter((s) => allPresentToday.has(s.id)).length;
    const pct =
      deptActive.length === 0
        ? 0
        : Number(((deptPresent / deptActive.length) * 100).toFixed(1));
    return {
      id: dept.id,
      code: dept.code,
      name: dept.name,
      totalStudents: deptStudents.length,
      activeStudents: deptActive.length,
      todayPresent: deptPresent,
      attendancePct: pct,
    };
  });

  // Monthly trends
  const filteredIdSet = new Set(filteredStudents.map((s) => s.id));
  const monthlyAgg = Array.from({ length: 12 }, (_, i) => ({
    month: MONTH_NAMES[i].slice(0, 3),
    presentCount: 0,
    absentCount: 0,
    attendancePct: 0,
  }));

  for (const row of yearAttendance ?? []) {
    if (departmentFilter && !filteredIdSet.has(row.student_id)) continue;
    const monthIdx = Number(row.attendance_date.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    if (row.status === "PRESENT") monthlyAgg[monthIdx].presentCount += 1;
    if (row.status === "ABSENT") monthlyAgg[monthIdx].absentCount += 1;
  }

  for (const m of monthlyAgg) {
    const total = m.presentCount + m.absentCount;
    m.attendancePct = total === 0 ? 0 : Number(((m.presentCount / total) * 100).toFixed(1));
  }

  return {
    todayDate,
    totalStudents,
    activeStudents,
    todayPresent,
    todayAbsent,
    todayPercentage,
    departments: departmentStats,
    monthlyTrends: monthlyAgg,
    recentRegistrations: (recentRegs ?? []).map((r) => {
      const dept = r.departments as unknown as { code: string } | null;
      return {
        id: r.id,
        student_id: r.student_id,
        full_name: r.full_name,
        roll_number: r.roll_number,
        department_code: dept?.code ?? "—",
        year: r.year,
        section: r.section,
        status: r.status,
        created_at: r.created_at,
      };
    }),
    recentScans: (recentScans ?? []).map((s) => {
      const stu = s.students as unknown as { full_name: string; student_id: string } | null;
      return {
        id: s.id,
        barcode_value: s.barcode_value,
        result: s.result,
        failure_reason: s.failure_reason,
        scanned_at: s.scanned_at,
        student_name: stu?.full_name ?? null,
        student_code: stu?.student_id ?? null,
      };
    }),
    recentAttendance: (recentAtt ?? []).map((a) => {
      const stu = a.students as unknown as {
        full_name: string;
        student_id: string;
        roll_number: string;
        departments: { code: string } | null;
      } | null;
      const sess = a.attendance_sessions as unknown as { name: string } | null;
      return {
        id: a.id,
        attendance_date: a.attendance_date,
        marked_at: a.marked_at,
        status: a.status,
        source: a.source,
        student_name: stu?.full_name ?? "Unknown",
        student_code: stu?.student_id ?? "—",
        roll_number: stu?.roll_number ?? "—",
        department_code: stu?.departments?.code ?? "—",
        session_name: sess?.name ?? "Daily",
      };
    }),
  };
  });
}
