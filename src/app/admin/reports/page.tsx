import { getISTDateString } from "@/lib/utils/ist-date";
import { getReportsSummary } from "@/lib/data/reports";
import { AdminReportsClient } from "@/components/admin/AdminReportsClient";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const year = Number(getISTDateString().slice(0, 4));
  const summary = await getReportsSummary({ year, threshold: 75 });
  return <AdminReportsClient initialData={summary} />;
}
