import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/utils/ist-date";
import { AcademicCalendarClient } from "@/components/admin/AcademicCalendarClient";
import type {
  AcademicCalendarDay,
  AcademicYear,
  AttendanceSession,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminAcademicCalendarPage() {
  const admin = createSupabaseAdminClient();
  const [{ data: years }, { data: days }, { data: sessions }] = await Promise.all([
    admin.from("academic_years").select("*").order("start_date", { ascending: false }),
    admin.from("academic_calendar").select("*").order("calendar_date", { ascending: false }),
    admin.from("attendance_sessions").select("*").order("sort_order"),
  ]);

  return (
    <AcademicCalendarClient
      initialYears={(years ?? []) as AcademicYear[]}
      initialCalendarDays={(days ?? []) as AcademicCalendarDay[]}
      initialSessions={(sessions ?? []) as AttendanceSession[]}
      todayIST={getISTDateString()}
    />
  );
}
