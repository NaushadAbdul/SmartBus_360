import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getBusFleet } from "@/lib/data/buses";
import { DriverGpsBroadcasterClient } from "@/components/bus/DriverGpsBroadcasterClient";

export const dynamic = "force-dynamic";

export default async function StaffBusTrackerPage() {
  const profile = await requireRole(["STAFF", "ADMIN"]);
  const { schemaReady, buses } = await getBusFleet({
    includeInactive: false,
    includeDeviceKey: false,
  });

  const isAssignedDriver = buses.some((b) => b.driver_profile_id === profile.id);
  if (
    profile.role === "STAFF" &&
    !profile.staff_permissions?.can_broadcast_bus &&
    !isAssignedDriver
  ) {
    redirect("/unauthorized");
  }

  return (
    <DriverGpsBroadcasterClient
      initialSchemaReady={schemaReady}
      initialBuses={buses}
      currentUserId={profile.id}
    />
  );
}
