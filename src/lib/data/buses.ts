import "server-only";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { getISTDateString } from "@/lib/utils/ist-date";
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
  const baseCols =
    "id, bus_number, bus_code, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, capacity, start_lat, start_lng, trip_status, is_active, created_at, updated_at";
  const selectCols = options?.includeDeviceKey ? `${baseCols}, device_key` : baseCols;

  let busQuery = admin.from("buses").select(selectCols).order("bus_number", { ascending: true });
  if (!options?.includeInactive) {
    busQuery = busQuery.eq("is_active", true);
  }

  const todayIST = getISTDateString();

  const [busRes, { data: stopRows }, { data: locRows }, attendanceRes] =
    await Promise.all([
      busQuery,
      admin.from("bus_stops").select("*").order("stop_order", { ascending: true }),
      admin.from("bus_live_locations").select("*"),
      admin
        .from("attendance")
        .select("bus_id, student_id")
        .eq("attendance_date", todayIST)
        .eq("status", "PRESENT")
        .not("bus_id", "is", null),
    ]);

  let busRows = busRes.data;
  const busErr = busRes.error;

  // Fallback gracefully if migration 005 columns (bus_code, capacity, start_lat) aren't added yet
  if (busErr && /column .* does not exist/i.test(busErr.message || "")) {
    const legacyCols = options?.includeDeviceKey
      ? "id, bus_number, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, device_key, trip_status, is_active, created_at, updated_at"
      : "id, bus_number, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, trip_status, is_active, created_at, updated_at";
    let fallbackQ = admin.from("buses").select(legacyCols).order("bus_number", { ascending: true });
    if (!options?.includeInactive) fallbackQ = fallbackQ.eq("is_active", true);
    const fb = await fallbackQ;
    if (fb.error) {
      if (isMissingTableError(fb.error)) return { schemaReady: false, buses: [] };
      throw new Error(fb.error.message);
    }
    busRows = fb.data as unknown as typeof busRows;
  } else if (busErr) {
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

  // Count distinct PRESENT students boarded on each bus today (handles multiple sessions accurately)
  const boardedSets = new Map<string, Set<string>>();
  if (!attendanceRes.error && attendanceRes.data) {
    for (const row of attendanceRes.data as { bus_id: string | null; student_id: string }[]) {
      if (!row.bus_id) continue;
      let set = boardedSets.get(row.bus_id);
      if (!set) {
        set = new Set<string>();
        boardedSets.set(row.bus_id, set);
      }
      set.add(row.student_id);
    }
  }

  const merged: BusWithRelations[] = typedBuses.map((b) => ({
    ...b,
    capacity: b.capacity ?? 50,
    stops: stopsByBus.get(b.id) ?? [],
    live_location: locByBus.get(b.id) ?? null,
    boarded_count: boardedSets.get(b.id)?.size ?? 0,
  }));

  return { schemaReady: true, buses: merged };
}
