import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { StaffManagementClient } from "@/components/admin/StaffManagementClient";
import type { Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("*")
    .in("role", ["ADMIN", "STAFF", "DRIVER"])
    .order("created_at", { ascending: false });

  return <StaffManagementClient initialStaff={(data ?? []) as Profile[]} />;
}
