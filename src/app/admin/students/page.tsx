import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getActiveDepartments } from "@/lib/data/catalog";
import { StudentsDirectoryClient } from "@/components/admin/StudentsDirectoryClient";
import type { Student } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const admin = createSupabaseAdminClient();
  const [{ data: students }, departments] = await Promise.all([
    admin
      .from("students")
      .select("*, department:departments(*), academic_year:academic_years(*), barcodes(*)")
      .order("created_at", { ascending: false }),
    getActiveDepartments(),
  ]);

  return (
    <StudentsDirectoryClient
      initialStudents={(students ?? []) as Student[]}
      departments={departments}
    />
  );
}
