import { requireRole } from "@/lib/auth/session";
import { getBusFleet } from "@/lib/data/buses";
import { StudentBusTrackerClient } from "@/components/bus/StudentBusTrackerClient";

export const dynamic = "force-dynamic";

export default async function StaffLiveBusesPage() {
  await requireRole(["STAFF", "ADMIN"]);
  const { schemaReady, buses } = await getBusFleet({
    includeInactive: false,
    includeDeviceKey: false,
  });

  return (
    <StudentBusTrackerClient
      initialSchemaReady={schemaReady}
      initialBuses={buses}
    />
  );
}
