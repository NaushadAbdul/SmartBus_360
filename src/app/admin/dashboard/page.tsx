import { getAdminDashboardMetrics } from "@/lib/data/admin-dashboard";
import { getCollegeSettings } from "@/lib/data/settings";
import { getBusFleet } from "@/lib/data/buses";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [metrics, settings, fleet] = await Promise.all([
    getAdminDashboardMetrics(),
    getCollegeSettings(),
    getBusFleet({ includeInactive: false, includeDeviceKey: false }),
  ]);
  return (
    <AdminDashboardClient
      initialMetrics={metrics}
      initialSettings={settings}
      busSchemaReady={fleet.schemaReady}
      initialBuses={fleet.buses}
    />
  );
}
