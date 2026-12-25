import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BarcodeManagementClient } from "@/components/admin/BarcodeManagementClient";

export const dynamic = "force-dynamic";

export default async function AdminBarcodesPage() {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("barcodes")
    .select(
      `
      *,
      student:students(id, student_id, full_name, roll_number, year, section, status, department:departments(code, name))
    `
    )
    .order("created_at", { ascending: false });

  return <BarcodeManagementClient initialBarcodes={(data ?? []) as never[]} />;
}
