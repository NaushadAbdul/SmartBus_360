import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getActiveDepartments } from "@/lib/data/catalog";
import { getCollegeSettings } from "@/lib/data/settings";
import { StudentProfileDetailClient } from "@/components/admin/StudentProfileDetailClient";
import type { Student } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminStudentDetailPage(
  props: PageProps<"/admin/students/[id]">
) {
  const { id } = await props.params;
  const search = await props.searchParams;
  const admin = createSupabaseAdminClient();

  const [{ data: student }, departments, settings] = await Promise.all([
    admin
      .from("students")
      .select("*, department:departments(*), academic_year:academic_years(*), barcodes(*)")
      .eq("id", id)
      .maybeSingle(),
    getActiveDepartments(),
    getCollegeSettings(),
  ]);

  if (!student) {
    notFound();
  }

  return (
    <StudentProfileDetailClient
      initialStudent={student as Student}
      departments={departments}
      collegeSettings={settings}
      justCreated={search.created === "1"}
    />
  );
}
