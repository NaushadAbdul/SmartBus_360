import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";
import type { CollegeSettings, Department } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = createSupabaseAdminClient();
  const [{ data: settings }, { data: departments }] = await Promise.all([
    admin.from("college_settings").select("*").limit(1).maybeSingle(),
    admin.from("departments").select("*").order("code"),
  ]);

  return (
    <AdminSettingsClient
      initialSettings={(settings ?? null) as CollegeSettings | null}
      initialDepartments={(departments ?? []) as Department[]}
    />
  );
}
