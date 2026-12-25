import { requireRole } from "@/lib/auth/session";
import { getBusFleet } from "@/lib/data/buses";
import { StudentBusTrackerClient } from "@/components/bus/StudentBusTrackerClient";

export const dynamic = "force-dynamic";

export default async function StudentBusTrackerPage() {
  await requireRole(["STUDENT"]);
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
