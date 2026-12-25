import "server-only";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import type { Bus, BusLiveLocation, BusStop, BusWithRelations } from "@/types/database";

export function generateBusDeviceKey(): string {
  return `BUSKEY-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist|schema cache/i.test(error.message || "")
  );
}

export async function getBusFleet(options?: {
  includeInactive?: boolean;
  includeDeviceKey?: boolean;
}): Promise<{ schemaReady: boolean; buses: BusWithRelations[] }> {
  if (!isSupabaseAdminConfigured()) {
    return { schemaReady: false, buses: [] };
  }

  const admin = createSupabaseAdminClient();
  const selectCols = options?.includeDeviceKey
    ? "id, bus_number, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, device_key, trip_status, is_active, created_at, updated_at"
    : "id, bus_number, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, trip_status, is_active, created_at, updated_at";

  let busQuery = admin.from("buses").select(selectCols).order("bus_number", { ascending: true });
  if (!options?.includeInactive) {
    busQuery = busQuery.eq("is_active", true);
  }

  const [{ data: busRows, error: busErr }, { data: stopRows }, { data: locRows }] =
    await Promise.all([
      busQuery,
      admin
        .from("bus_stops")
        .select("*")
        .order("stop_order", { ascending: true }),
      admin.from("bus_live_locations").select("*"),
    ]);

  if (busErr) {
    if (isMissingTableError(busErr)) {
      return { schemaReady: false, buses: [] };
    }
    throw new Error(busErr.message);
  }

  const typedBuses = (busRows ?? []) as unknown as Bus[];
  const typedStops = (stopRows ?? []) as BusStop[];
  const typedLocs = (locRows ?? []) as BusLiveLocation[];

  const stopsByBus = new Map<string, BusStop[]>();
  for (const s of typedStops) {
    const arr = stopsByBus.get(s.bus_id) ?? [];
    arr.push(s);
    stopsByBus.set(s.bus_id, arr);
  }

  const locByBus = new Map<string, BusLiveLocation>();
  for (const loc of typedLocs) {
    locByBus.set(loc.bus_id, loc);
  }

  const merged: BusWithRelations[] = typedBuses.map((b) => ({
    ...b,
    stops: stopsByBus.get(b.id) ?? [],
    live_location: locByBus.get(b.id) ?? null,
  }));

  return { schemaReady: true, buses: merged };
}
