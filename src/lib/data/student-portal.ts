import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAcademicYears, getActiveSessions } from "@/lib/data/catalog";
import { getCollegeSettings } from "@/lib/data/settings";
import { computeCollegeAttendanceRegister } from "@/lib/attendance/register-engine";
import { getISTDateString } from "@/lib/utils/ist-date";
import type {
  AcademicCalendarDay,
  AttendanceRecord,
  Barcode,
  Student,
} from "@/types/database";

export async function getStudentPortalContext(
  userId: string,
  sessionId?: string | null
) {
  const supabase = await createSupabaseServerClient();

  const [{ data: student }, academicYears, sessions, collegeSettings] = await Promise.all([
    supabase
      .from("students")
      .select("*, department:departments(*), academic_year:academic_years(*), barcodes(*)")
      .eq("user_id", userId)
      .maybeSingle(),
    getAcademicYears(),
    getActiveSessions(),
    getCollegeSettings(),
  ]);

  if (!student) {
    return null;
  }

  const currentYear =
    academicYears.find((y) => y.id === student.academic_year_id) ??
    academicYears.find((y) => y.is_current) ??
    academicYears[0] ??
    null;

  const calendarYear = Number(getISTDateString().slice(0, 4));
  const yearStart = `${calendarYear}-01-01`;
  const yearEnd = `${calendarYear}-12-31`;

  const [{ data: attendanceRecords }, { data: calendarDays }] = await Promise.all([
    supabase
      .from("attendance")
      .select("*")
      .eq("student_id", student.id)
      .gte("attendance_date", yearStart)
      .lte("attendance_date", yearEnd)
      .order("attendance_date", { ascending: false }),
    supabase
      .from("academic_calendar")
      .select("*")
      .gte("calendar_date", yearStart)
      .lte("calendar_date", yearEnd),
  ]);

  const register = computeCollegeAttendanceRegister({
    calendarYear,
    academicYear: currentYear,
    attendanceRecords: (attendanceRecords ?? []) as AttendanceRecord[],
    calendarDays: (calendarDays ?? []) as AcademicCalendarDay[],
    weeklyHolidays: collegeSettings?.weekly_holidays ?? [0],
    sessionIdFilter: sessionId || null,
  });

  const typedStudent = student as Student;
  const activeBarcode =
    (typedStudent.barcodes as Barcode[] | undefined)?.find(
      (b) => b.status === "ACTIVE"
    ) ?? null;

  return {
    student: typedStudent,
    activeBarcode,
    academicYears,
    currentAcademicYear: currentYear,
    sessions,
    collegeSettings,
    attendanceRecords: (attendanceRecords ?? []) as AttendanceRecord[],
    register,
  };
}

export async function getRegisterForAnyStudent(params: {
  studentId: string;
  calendarYear: number;
  academicYearId?: string | null;
  sessionId?: string | null;
}) {
  const admin = createSupabaseAdminClient();
  const { studentId, calendarYear, academicYearId, sessionId } = params;

  const yearStart = `${calendarYear}-01-01`;
  const yearEnd = `${calendarYear}-12-31`;

  const [
    { data: student },
    academicYears,
    { data: attendanceRecords },
    { data: calendarDays },
    collegeSettings,
  ] = await Promise.all([
    admin
      .from("students")
      .select("*, department:departments(*), academic_year:academic_years(*)")
      .eq("id", studentId)
      .maybeSingle(),
    getAcademicYears(),
    admin
      .from("attendance")
      .select("*")
      .eq("student_id", studentId)
      .gte("attendance_date", yearStart)
      .lte("attendance_date", yearEnd),
    admin
      .from("academic_calendar")
      .select("*")
      .gte("calendar_date", yearStart)
      .lte("calendar_date", yearEnd),
    getCollegeSettings(),
  ]);

  if (!student) return null;

  const selectedYear =
    academicYears.find((y) => y.id === (academicYearId || student.academic_year_id)) ??
    academicYears.find((y) => y.is_current) ??
    academicYears[0] ??
    null;

  const register = computeCollegeAttendanceRegister({
    calendarYear,
    academicYear: selectedYear,
    attendanceRecords: (attendanceRecords ?? []) as AttendanceRecord[],
    calendarDays: (calendarDays ?? []) as AcademicCalendarDay[],
    weeklyHolidays: collegeSettings?.weekly_holidays ?? [0],
    sessionIdFilter: sessionId || null,
  });

  return {
    student: student as Student,
    register,
    academicYears,
    collegeSettings,
  };
}
