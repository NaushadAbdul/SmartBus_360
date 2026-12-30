import {
  getDayOfWeekFromDateStr,
  getDaysInMonth,
  getISTDateString,
  toDateStr,
} from "@/lib/utils/ist-date";
import type {
  AcademicCalendarDay,
  AcademicYear,
  AttendanceRecord,
} from "@/types/database";

export type RegisterCellState = "P" | "A" | "HOLIDAY" | "FUTURE" | "BLANK";

export interface RegisterDayCell {
  day: number;
  dateStr: string | null;
  state: RegisterCellState;
  title?: string;
}

export interface RegisterMonthRow {
  monthIndex: number; // 0..11
  monthName: string;
  days: RegisterDayCell[]; // always length 31 (days 1..31)
  totalP: number;
  totalA: number;
  totalWorkingDays: number;
  percentage: number;
}

export interface CollegeAttendanceRegisterData {
  calendarYear: number;
  academicYearLabel: string;
  months: RegisterMonthRow[];
  annualP: number;
  annualA: number;
  annualWorkingDays: number;
  annualPercentage: number;
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const HOLIDAY_TYPES = new Set([
  "WEEKLY_HOLIDAY",
  "PUBLIC_HOLIDAY",
  "COLLEGE_HOLIDAY",
]);

export function computeCollegeAttendanceRegister(params: {
  calendarYear: number;
  academicYear: AcademicYear | null;
  attendanceRecords: Pick<AttendanceRecord, "attendance_date" | "status" | "session_id">[];
  calendarDays: Pick<
    AcademicCalendarDay,
    "calendar_date" | "day_type" | "title" | "is_finalized"
  >[];
  weeklyHolidays: number[];
  sessionIdFilter?: string | null;
  activeScanDates?: Set<string> | string[];
  todaySlotClosed?: boolean;
}): CollegeAttendanceRegisterData {
  const {
    calendarYear,
    academicYear,
    attendanceRecords,
    calendarDays,
    weeklyHolidays,
    sessionIdFilter,
    activeScanDates,
    todaySlotClosed = false,
  } = params;

  const todayIST = getISTDateString();
  const activeScanDatesSet =
    activeScanDates instanceof Set
      ? activeScanDates
      : new Set(activeScanDates ?? []);

  // Group attendance records by date
  const attendanceByDate = new Map<string, { hasPresent: boolean; hasAbsent: boolean }>();
  for (const rec of attendanceRecords) {
    if (sessionIdFilter && rec.session_id !== sessionIdFilter) continue;
    const entry = attendanceByDate.get(rec.attendance_date) ?? {
      hasPresent: false,
      hasAbsent: false,
    };
    if (rec.status === "PRESENT") entry.hasPresent = true;
    if (rec.status === "ABSENT") entry.hasAbsent = true;
    attendanceByDate.set(rec.attendance_date, entry);
  }

  const calendarByDate = new Map<
    string,
    Pick<AcademicCalendarDay, "calendar_date" | "day_type" | "title" | "is_finalized">
  >();
  for (const c of calendarDays) {
    calendarByDate.set(c.calendar_date, c);
  }

  const weeklySet = new Set(weeklyHolidays);
  let annualP = 0;
  let annualA = 0;

  const months: RegisterMonthRow[] = MONTH_NAMES.map((monthName, monthIndex) => {
    const daysInMonth = getDaysInMonth(calendarYear, monthIndex);
    let totalP = 0;
    let totalA = 0;

    const days: RegisterDayCell[] = [];
    for (let day = 1; day <= 31; day++) {
      if (day > daysInMonth) {
        days.push({ day, dateStr: null, state: "BLANK" });
        continue;
      }

      const dateStr = toDateStr(calendarYear, monthIndex, day);

      if (academicYear) {
        if (dateStr < academicYear.start_date || dateStr > academicYear.end_date) {
          days.push({ day, dateStr, state: "BLANK" });
          continue;
        }
      }

      if (dateStr > todayIST) {
        days.push({ day, dateStr, state: "FUTURE" });
        continue;
      }

      const cal = calendarByDate.get(dateStr);
      const dayOfWeek = getDayOfWeekFromDateStr(dateStr);

      // Holiday check (explicit calendar holiday OR default weekly holiday without override)
      if (cal && HOLIDAY_TYPES.has(cal.day_type)) {
        days.push({
          day,
          dateStr,
          state: "HOLIDAY",
          title: cal.title || cal.day_type.replace("_", " "),
        });
        continue;
      }

      if (!cal && weeklySet.has(dayOfWeek)) {
        days.push({
          day,
          dateStr,
          state: "HOLIDAY",
          title: "Weekly Holiday",
        });
        continue;
      }

      const att = attendanceByDate.get(dateStr);
      if (att?.hasPresent) {
        totalP += 1;
        days.push({ day, dateStr, state: "P" });
        continue;
      }

      if (
        att?.hasAbsent ||
        (cal?.is_finalized && !HOLIDAY_TYPES.has(cal.day_type)) ||
        (dateStr < todayIST && activeScanDatesSet.has(dateStr)) ||
        (dateStr === todayIST && todaySlotClosed)
      ) {
        totalA += 1;
        days.push({ day, dateStr, state: "A" });
        continue;
      }

      days.push({ day, dateStr, state: "BLANK" });
    }

    const totalWorkingDays = totalP + totalA;
    const percentage =
      totalWorkingDays === 0 ? 0 : Number(((totalP / totalWorkingDays) * 100).toFixed(1));

    annualP += totalP;
    annualA += totalA;

    return {
      monthIndex,
      monthName,
      days,
      totalP,
      totalA,
      totalWorkingDays,
      percentage,
    };
  });

  const annualWorkingDays = annualP + annualA;
  const annualPercentage =
    annualWorkingDays === 0
      ? 0
      : Number(((annualP / annualWorkingDays) * 100).toFixed(1));

  return {
    calendarYear,
    academicYearLabel: academicYear?.label ?? String(calendarYear),
    months,
    annualP,
    annualA,
    annualWorkingDays,
    annualPercentage,
  };
}
