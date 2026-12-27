import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  enrichBarcodesWithBusInfo,
  selectBarcodesWithStudent,
} from "@/lib/data/barcodes";
import { BarcodeManagementClient } from "@/components/admin/BarcodeManagementClient";

export const dynamic = "force-dynamic";

export default async function AdminBarcodesPage() {
  const admin = createSupabaseAdminClient();
  const { data } = await selectBarcodesWithStudent(admin);
  const enriched = await enrichBarcodesWithBusInfo(admin, data);

  return <BarcodeManagementClient initialBarcodes={enriched} />;
}
