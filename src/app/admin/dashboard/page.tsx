import { getAdminDashboardMetrics } from "@/lib/data/admin-dashboard";
import { getCollegeSettings } from "@/lib/data/settings";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [metrics, settings] = await Promise.all([
    getAdminDashboardMetrics(),
    getCollegeSettings(),
  ]);
  return <AdminDashboardClient initialMetrics={metrics} initialSettings={settings} />;
}
