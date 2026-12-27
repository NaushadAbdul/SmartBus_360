import { requireRole } from "@/lib/auth/session";
import {
  getBusDirectorySummaries,
  getIndividualBusAttendanceSheet,
} from "@/lib/data/bus-attendance";
import { getISTDateString } from "@/lib/utils/ist-date";
import { BusAttendanceSheetClient } from "@/components/attendance/BusAttendanceSheetClient";

export const dynamic = "force-dynamic";

export default async function StaffBusAttendancePage() {
  const profile = await requireRole(["STAFF", "ADMIN"]);
  const today = getISTDateString();
  const buses = await getBusDirectorySummaries();
  const defaultBusNumber = buses[0]?.busNumber ?? 3;
  const sheet = await getIndividualBusAttendanceSheet({
    busNumber: defaultBusNumber,
    dateIST: today,
  });

  const canScan =
    profile.role === "ADMIN" || Boolean(profile.staff_permissions?.can_scan);

  return (
    <BusAttendanceSheetClient
      initialBuses={buses}
      initialSheet={sheet}
      scannerHref={canScan ? "/staff/scan-attendance" : "/staff/dashboard"}
    />
  );
}
