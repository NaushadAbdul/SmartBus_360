import {
  getBusDirectorySummaries,
  getIndividualBusAttendanceSheet,
} from "@/lib/data/bus-attendance";
import { getISTDateString } from "@/lib/utils/ist-date";
import { BusAttendanceSheetClient } from "@/components/attendance/BusAttendanceSheetClient";

export const dynamic = "force-dynamic";

export default async function AdminBusAttendancePage() {
  const today = getISTDateString();
  const buses = await getBusDirectorySummaries();
  const defaultBusNumber = buses[0]?.busNumber ?? 3;
  const sheet = await getIndividualBusAttendanceSheet({
    busNumber: defaultBusNumber,
    dateIST: today,
  });

  return (
    <BusAttendanceSheetClient
      initialBuses={buses}
      initialSheet={sheet}
      scannerHref="/admin/scan-attendance"
    />
  );
}
