import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getActiveSessions } from "@/lib/data/catalog";
import { getBusFleet } from "@/lib/data/buses";
import { getCollegeSettings } from "@/lib/data/settings";
import { evaluateBarcodeWindowStatus } from "@/lib/utils/barcode-schedule";
import { getISTDateString } from "@/lib/utils/ist-date";
import { MobileBarcodeScanner } from "@/components/scanner/MobileBarcodeScanner";

export const dynamic = "force-dynamic";

export default async function StaffScanAttendancePage() {
  const profile = await requireRole(["STAFF", "ADMIN"]);
  if (profile.role !== "ADMIN" && !profile.staff_permissions?.can_scan) {
    redirect("/unauthorized");
  }

  const [sessions, fleet, settings] = await Promise.all([
    getActiveSessions(),
    getBusFleet({ includeInactive: false, includeDeviceKey: false }),
    getCollegeSettings(),
  ]);

  const barcodeStatus = evaluateBarcodeWindowStatus(settings);

  return (
    <MobileBarcodeScanner
      sessions={sessions}
      todayIST={getISTDateString()}
      buses={fleet.buses}
      initialBarcodeStatus={barcodeStatus}
    />
  );
}
