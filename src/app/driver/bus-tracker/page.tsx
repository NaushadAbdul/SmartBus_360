import { requireRole } from "@/lib/auth/session";
import { getBusFleet } from "@/lib/data/buses";
import { DriverGpsBroadcasterClient } from "@/components/bus/DriverGpsBroadcasterClient";

export const dynamic = "force-dynamic";

export default async function DriverBusTrackerPage() {
  const profile = await requireRole(["DRIVER", "ADMIN"]);
  const { schemaReady, buses } = await getBusFleet({
    includeInactive: false,
    includeDeviceKey: false,
  });

  return (
    <DriverGpsBroadcasterClient
      initialSchemaReady={schemaReady}
      initialBuses={buses}
      currentUserId={profile.id}
    />
  );
}
