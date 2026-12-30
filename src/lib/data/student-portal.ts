import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAcademicYears, getActiveSessions } from "@/lib/data/catalog";
import { getCollegeSettings } from "@/lib/data/settings";
import { computeCollegeAttendanceRegister } from "@/lib/attendance/register-engine";
import { evaluateSessionSlotClosedState } from "@/lib/utils/barcode-schedule";
import {
  getDayOfWeekFromDateStr,
  getISTDateString,
  getISTTimeString,
} from "@/lib/utils/ist-date";
import type {
  AcademicCalendarDay,
  AttendanceRecord,
  AttendanceSession,
  Barcode,
  CollegeSettings,
  Student,
} from "@/types/database";

async function loadCampusScanDatesAndTodaySlot(params: {
  calendarYear: number;
  sessions: AttendanceSession[];
  collegeSettings: CollegeSettings | null;
  calendarDays: Pick<AcademicCalendarDay, "calendar_date" | "day_type" | "is_finalized">[];
  sessionIdFilter?: string | null;
}) {
  const { calendarYear, sessions, collegeSettings, calendarDays, sessionIdFilter } = params;
  const admin = createSupabaseAdminClient();
  const todayIST = getISTDateString();
  const yearStart = `${calendarYear}-01-01`;
  const yearEnd = `${calendarYear}-12-31`;

  const morningIds = new Set<string>();
  const eveningIds = new Set<string>();
  for (const s of sessions) {
    const code = s.code.toUpperCase();
    const name = s.name.toLowerCase();
    if (code === "EVENING" || code === "AFTERNOON" || /evening|afternoon/.test(name)) {
      eveningIds.add(s.id);
    } else {
      morningIds.add(s.id);
    }
  }

  const allDates = new Set<string>();
  const filteredDates = new Set<string>();
  let hasMorningToday = false;
  let hasEveningToday = false;

  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("attendance")
      .select("attendance_date, session_id")
      .eq("status", "PRESENT")
      .gte("attendance_date", yearStart)
      .lte("attendance_date", yearEnd)
      .range(from, from + 999);

    if (error || !data) break;
    for (const row of data) {
      allDates.add(row.attendance_date);
      if (!sessionIdFilter || row.session_id === sessionIdFilter) {
        filteredDates.add(row.attendance_date);
      }
      if (row.attendance_date === todayIST) {
        if (eveningIds.has(row.session_id)) hasEveningToday = true;
        else if (morningIds.has(row.session_id)) hasMorningToday = true;
      }
    }
    if (data.length < 1000) break;
  }

  const holidayTypes = new Set([
    "WEEKLY_HOLIDAY",
    "PUBLIC_HOLIDAY",
    "COLLEGE_HOLIDAY",
  ]);
  const todayCal = calendarDays.find((c) => c.calendar_date === todayIST);
  const weeklyHolidays = collegeSettings?.weekly_holidays ?? [0];
  const isTodayHoliday = todayCal
    ? holidayTypes.has(todayCal.day_type)
    : weeklyHolidays.includes(getDayOfWeekFromDateStr(todayIST));

  const slotState = evaluateSessionSlotClosedState(collegeSettings, todayIST, {
    hasMorningScans: hasMorningToday,
    hasEveningScans: hasEveningToday,
  });

  let todaySlotClosed = false;
  if (!isTodayHoliday) {
    if (sessionIdFilter && morningIds.has(sessionIdFilter)) {
      todaySlotClosed = slotState.morningEnded;
    } else if (sessionIdFilter && eveningIds.has(sessionIdFilter)) {
      todaySlotClosed = slotState.eveningEnded;
    } else if (sessionIdFilter) {
      todaySlotClosed =
        filteredDates.has(todayIST) && (slotState.morningEnded || slotState.eveningEnded);
    } else {
      todaySlotClosed = slotState.morningEnded || slotState.eveningEnded;
    }
  }

  return {
    activeScanDates: filteredDates,
    todaySlotClosed,
    slotState,
    morningIds,
    eveningIds,
    isTodayHoliday,
    todayFinalized: Boolean(todayCal?.is_finalized && !isTodayHoliday),
  };
}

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

  const todayIST = getISTDateString();
  const calendarYear = Number(todayIST.slice(0, 4));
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

  const typedRecords = (attendanceRecords ?? []) as AttendanceRecord[];
  const typedCalDays = (calendarDays ?? []) as AcademicCalendarDay[];

  const scanActivity = await loadCampusScanDatesAndTodaySlot({
    calendarYear,
    sessions,
    collegeSettings,
    calendarDays: typedCalDays,
    sessionIdFilter: sessionId || null,
  });

  const register = computeCollegeAttendanceRegister({
    calendarYear,
    academicYear: currentYear,
    attendanceRecords: typedRecords,
    calendarDays: typedCalDays,
    weeklyHolidays: collegeSettings?.weekly_holidays ?? [0],
    sessionIdFilter: sessionId || null,
    activeScanDates: scanActivity.activeScanDates,
    todaySlotClosed: scanActivity.todaySlotClosed,
  });

  // Compute today's live Morning & Evening status (P / A / Pending) for Student Dashboard
  let todayMorningStatus: "PRESENT" | "ABSENT" | "PENDING" = "PENDING";
  let todayMorningMarkedAt: string | null = null;
  let todayEveningStatus: "PRESENT" | "ABSENT" | "PENDING" = "PENDING";
  let todayEveningMarkedAt: string | null = null;

  for (const r of typedRecords) {
    if (r.attendance_date !== todayIST) continue;
    if (scanActivity.eveningIds.has(r.session_id)) {
      todayEveningStatus = r.status;
      todayEveningMarkedAt = getISTTimeString(new Date(r.marked_at));
    } else if (
      scanActivity.morningIds.has(r.session_id) ||
      todayMorningStatus === "PENDING"
    ) {
      todayMorningStatus = r.status;
      todayMorningMarkedAt = getISTTimeString(new Date(r.marked_at));
    }
  }

  if (
    todayMorningStatus === "PENDING" &&
    !scanActivity.isTodayHoliday &&
    (scanActivity.slotState.morningEnded || scanActivity.todayFinalized)
  ) {
    todayMorningStatus = "ABSENT";
  }
  if (
    todayEveningStatus === "PENDING" &&
    !scanActivity.isTodayHoliday &&
    (scanActivity.slotState.eveningEnded || scanActivity.todayFinalized)
  ) {
    todayEveningStatus = "ABSENT";
  }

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
    attendanceRecords: typedRecords,
    register,
    todayIST,
    todayMorningStatus,
    todayMorningMarkedAt,
    todayEveningStatus,
    todayEveningMarkedAt,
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
    sessions,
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
    getActiveSessions(),
    getCollegeSettings(),
  ]);

  if (!student) return null;

  const selectedYear =
    academicYears.find((y) => y.id === (academicYearId || student.academic_year_id)) ??
    academicYears.find((y) => y.is_current) ??
    academicYears[0] ??
    null;

  const typedCalDays = (calendarDays ?? []) as AcademicCalendarDay[];
  const scanActivity = await loadCampusScanDatesAndTodaySlot({
    calendarYear,
    sessions,
    collegeSettings,
    calendarDays: typedCalDays,
    sessionIdFilter: sessionId || null,
  });

  const register = computeCollegeAttendanceRegister({
    calendarYear,
    academicYear: selectedYear,
    attendanceRecords: (attendanceRecords ?? []) as AttendanceRecord[],
    calendarDays: typedCalDays,
    weeklyHolidays: collegeSettings?.weekly_holidays ?? [0],
    sessionIdFilter: sessionId || null,
    activeScanDates: scanActivity.activeScanDates,
    todaySlotClosed: scanActivity.todaySlotClosed,
  });

  return {
    student: student as Student,
    register,
    academicYears,
    collegeSettings,
  };
}
