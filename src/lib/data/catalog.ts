import "server-only";
import { unstable_cache } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AcademicYear, AttendanceSession, Department } from "@/types/database";

export const getActiveDepartments = unstable_cache(
  async (): Promise<Department[]> => {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("departments")
      .select("*")
      .eq("is_active", true)
      .order("code");
    return (data ?? []) as Department[];
  },
  ["active-departments"],
  { revalidate: 300, tags: ["academic-catalog"] }
);

export const getAcademicYears = unstable_cache(
  async (): Promise<AcademicYear[]> => {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("academic_years")
      .select("*")
      .order("start_date", { ascending: false });
    return (data ?? []) as AcademicYear[];
  },
  ["academic-years"],
  { revalidate: 300, tags: ["academic-catalog"] }
);

export const getActiveSessions = unstable_cache(
  async (): Promise<AttendanceSession[]> => {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("attendance_sessions")
      .select("*")
      .eq("is_active", true)
      .order("sort_order");
    return (data ?? []) as AttendanceSession[];
  },
  ["active-sessions"],
  { revalidate: 300, tags: ["academic-catalog"] }
);
