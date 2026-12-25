import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { MONTH_NAMES } from "@/lib/attendance/register-engine";
import { cacheThrough } from "@/lib/cache/redis";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";
import type { Department } from "@/types/database";

export interface ReportsQueryOptions {
  year: number;
  departmentId?: string;
  classYear?: string;
  section?: string;
  threshold?: number;
}

export async function getReportsSummary(options: ReportsQueryOptions) {
  const {
    year,
    departmentId = "",
    classYear = "",
    section = "",
    threshold = 75,
  } = options;

  const cacheKey = `cache:reports:${year}:${departmentId}:${classYear}:${section}:${threshold}`;
  return cacheThrough(cacheKey, 45, async () => {
    const admin = createSupabaseAdminClient();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;

    const [{ data: departments }, { data: students }, { data: attendance }] =
      await supabaseBreaker.execute(async () => {
        return await Promise.all([
          admin.from("departments").select("*").eq("is_active", true).order("code"),
          admin
            .from("students")
            .select(
              "id, student_id, full_name, roll_number, department_id, year, semester, section, status, department:departments(code, name)"
            )
            .eq("status", "ACTIVE"),
          admin
            .from("attendance")
            .select("student_id, attendance_date, status")
            .gte("attendance_date", yearStart)
            .lte("attendance_date", yearEnd),
        ]);
      }, 8000);

  const normalizedSection = section.trim().toUpperCase();
  const filteredStudents = (students ?? []).filter((s) => {
    if (departmentId && s.department_id !== departmentId) return false;
    if (classYear && String(s.year) !== classYear) return false;
    if (normalizedSection && s.section.toUpperCase() !== normalizedSection) return false;
    return true;
  });

  const stuMap = new Map<string, { presentDays: Set<string>; absentDays: Set<string> }>();
  for (const s of filteredStudents) {
    stuMap.set(s.id, { presentDays: new Set(), absentDays: new Set() });
  }

  for (const a of attendance ?? []) {
    const entry = stuMap.get(a.student_id);
    if (!entry) continue;
    if (a.status === "PRESENT") {
      entry.presentDays.add(a.attendance_date);
      entry.absentDays.delete(a.attendance_date);
    } else if (a.status === "ABSENT" && !entry.presentDays.has(a.attendance_date)) {
      entry.absentDays.add(a.attendance_date);
    }
  }

  const studentSummaries = filteredStudents.map((s) => {
    const counts = stuMap.get(s.id)!;
    const p = counts.presentDays.size;
    const a = counts.absentDays.size;
    const working = p + a;
    const pct = working === 0 ? 0 : Number(((p / working) * 100).toFixed(1));
    const dept = s.department as unknown as { code: string; name: string } | null;
    return {
      id: s.id,
      student_id: s.student_id,
      full_name: s.full_name,
      roll_number: s.roll_number,
      department_code: dept?.code ?? "—",
      department_name: dept?.name ?? "—",
      year: s.year,
      section: s.section,
      present: p,
      absent: a,
      working,
      percentage: pct,
    };
  });

  const lowAttendance = studentSummaries.filter(
    (s) => s.working > 0 && s.percentage < threshold
  );

  const deptSummary = ((departments ?? []) as Department[]).map((d) => {
    const list = studentSummaries.filter((s) => s.department_code === d.code);
    const totalP = list.reduce((acc, s) => acc + s.present, 0);
    const totalA = list.reduce((acc, s) => acc + s.absent, 0);
    const totalW = totalP + totalA;
    return {
      code: d.code,
      name: d.name,
      studentCount: list.length,
      present: totalP,
      absent: totalA,
      percentage: totalW === 0 ? 0 : Number(((totalP / totalW) * 100).toFixed(1)),
    };
  });

  const yearGroupMap = new Map<number, { p: number; a: number; count: number }>();
  const sectionGroupMap = new Map<string, { p: number; a: number; count: number }>();
  for (const s of studentSummaries) {
    const yg = yearGroupMap.get(s.year) ?? { p: 0, a: 0, count: 0 };
    yg.p += s.present;
    yg.a += s.absent;
    yg.count += 1;
    yearGroupMap.set(s.year, yg);

    const secKey = `${s.department_code} Yr ${s.year}-${s.section}`;
    const sg = sectionGroupMap.get(secKey) ?? { p: 0, a: 0, count: 0 };
    sg.p += s.present;
    sg.a += s.absent;
    sg.count += 1;
    sectionGroupMap.set(secKey, sg);
  }

  const yearSummary = Array.from(yearGroupMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([yr, v]) => ({
      year: yr,
      studentCount: v.count,
      present: v.p,
      absent: v.a,
      percentage: v.p + v.a === 0 ? 0 : Number(((v.p / (v.p + v.a)) * 100).toFixed(1)),
    }));

  const sectionSummary = Array.from(sectionGroupMap.entries()).map(([label, v]) => ({
    label,
    studentCount: v.count,
    present: v.p,
    absent: v.a,
    percentage: v.p + v.a === 0 ? 0 : Number(((v.p / (v.p + v.a)) * 100).toFixed(1)),
  }));

  const monthlySummary = MONTH_NAMES.map((mName, idx) => {
    const mm = String(idx + 1).padStart(2, "0");
    const prefix = `${year}-${mm}-`;
    let p = 0;
    let a = 0;
    for (const row of attendance ?? []) {
      if (!stuMap.has(row.student_id)) continue;
      if (!row.attendance_date.startsWith(prefix)) continue;
      if (row.status === "PRESENT") p += 1;
      if (row.status === "ABSENT") a += 1;
    }
    return {
      month: mName,
      present: p,
      absent: a,
      percentage: p + a === 0 ? 0 : Number(((p / (p + a)) * 100).toFixed(1)),
    };
  });

  return {
    year,
    threshold,
    departments: (departments ?? []) as Department[],
    deptSummary,
    yearSummary,
    sectionSummary,
    monthlySummary,
    lowAttendance,
    studentSummaries,
  };
  });
}
