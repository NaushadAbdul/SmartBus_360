import { getAdminDashboardMetrics } from "@/lib/data/admin-dashboard";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const metrics = await getAdminDashboardMetrics();
  return <AdminDashboardClient initialMetrics={metrics} />;
}
