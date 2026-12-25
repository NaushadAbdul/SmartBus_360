import { requireRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getBusFleet } from "@/lib/data/buses";
import { AdminBusManagementClient } from "@/components/bus/AdminBusManagementClient";
import type { Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminBusesPage() {
  await requireRole(["ADMIN"]);
  const admin = createSupabaseAdminClient();

  const [{ schemaReady, buses }, { data: staffRows }] = await Promise.all([
    getBusFleet({ includeInactive: true, includeDeviceKey: true }),
    admin
      .from("profiles")
      .select("id, full_name, email")
      .in("role", ["STAFF", "ADMIN"])
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
  ]);

  return (
    <AdminBusManagementClient
      initialSchemaReady={schemaReady}
      initialBuses={buses}
      staffProfiles={(staffRows ?? []) as Pick<Profile, "id" | "full_name" | "email">[]}
    />
  );
}
