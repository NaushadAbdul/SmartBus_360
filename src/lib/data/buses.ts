import "server-only";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { getISTDateString, getISTMidnightUtcIso } from "@/lib/utils/ist-date";
import { getBusRouteForCode, parseBusCodeFromLabel } from "@/lib/utils/geo";
import type {
  Bus,
  BusLiveLocation,
  BusStop,
  BusTrailPoint,
  BusWithRelations,
} from "@/types/database";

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
}): Promise<{ schemaReady: boolean; buses: BusWithRelations[]; todayIST: string }> {
  const todayIST = getISTDateString();

  if (!isSupabaseAdminConfigured()) {
    return { schemaReady: false, buses: [], todayIST };
  }

  const admin = createSupabaseAdminClient();
  const baseCols =
    "id, bus_number, bus_code, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, capacity, start_lat, start_lng, trip_started_at, trip_status, is_active, created_at, updated_at";
  const selectCols = options?.includeDeviceKey ? `${baseCols}, device_key` : baseCols;

  let busQuery = admin.from("buses").select(selectCols).order("bus_number", { ascending: true });
  if (!options?.includeInactive) {
    busQuery = busQuery.eq("is_active", true);
  }

  const todayMidnightUtcIso = getISTMidnightUtcIso(todayIST);
  const todayMidnightMs = new Date(todayMidnightUtcIso).getTime();

  const [
    busRes,
    { data: stopRows },
    { data: locRows },
    { data: trailRows },
    primaryAttendanceRes,
  ] = await Promise.all([
    busQuery,
    admin.from("bus_stops").select("*").order("stop_order", { ascending: true }),
    admin.from("bus_live_locations").select("*"),
    admin
      .from("bus_location_history")
      .select("bus_id, lat, lng, recorded_at")
      .gte("recorded_at", todayMidnightUtcIso)
      .order("recorded_at", { ascending: true })
      .range(0, 1999),
    admin
      .from("attendance")
      .select("bus_id, student_id, marked_at, bus_boarded_at")
      .eq("attendance_date", todayIST)
      .eq("status", "PRESENT")
      .not("bus_id", "is", null),
  ]);

  let attendanceRes = primaryAttendanceRes;
  if (
    attendanceRes.error &&
    /column .* does not exist/i.test(attendanceRes.error.message || "")
  ) {
    attendanceRes = (await admin
      .from("attendance")
      .select("bus_id, student_id, marked_at")
      .eq("attendance_date", todayIST)
      .eq("status", "PRESENT")
      .not("bus_id", "is", null)) as typeof primaryAttendanceRes;
  }

  let busRows = busRes.data;
  const busErr = busRes.error;

  // Fallback gracefully if migration 005/007 columns (bus_code, capacity, start_lat, trip_started_at) aren't added yet
  if (busErr && /column .* does not exist/i.test(busErr.message || "")) {
    const legacyCols = options?.includeDeviceKey
      ? "id, bus_number, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, device_key, trip_status, is_active, created_at, updated_at"
      : "id, bus_number, route_name, vehicle_reg_no, driver_name, driver_phone, driver_profile_id, trip_status, is_active, created_at, updated_at";
    let fallbackQ = admin.from("buses").select(legacyCols).order("bus_number", { ascending: true });
    if (!options?.includeInactive) fallbackQ = fallbackQ.eq("is_active", true);
    const fb = await fallbackQ;
    if (fb.error) {
      if (isMissingTableError(fb.error)) return { schemaReady: false, buses: [], todayIST };
      throw new Error(fb.error.message);
    }
    busRows = fb.data as unknown as typeof busRows;
  } else if (busErr) {
    if (isMissingTableError(busErr)) {
      return { schemaReady: false, buses: [], todayIST };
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

  // Automatic 24-hour IST midnight reset: exclude and clean up previous-day live trips/pins
  const staleLocBusIds: string[] = [];
  const locByBus = new Map<string, BusLiveLocation>();
  for (const loc of typedLocs) {
    const locMs = new Date(loc.updated_at).getTime();
    if (!Number.isNaN(locMs) && locMs < todayMidnightMs) {
      staleLocBusIds.push(loc.bus_id);
      continue;
    }
    locByBus.set(loc.bus_id, loc);
  }

  const staleTripBusIds: string[] = [];
  for (const b of typedBuses) {
    if (b.trip_status === "IDLE" || b.trip_status === "MAINTENANCE") continue;
    const hasTodayLoc = locByBus.has(b.id);
    const busUpdatedMs = new Date(b.updated_at).getTime();
    if (!hasTodayLoc && !Number.isNaN(busUpdatedMs) && busUpdatedMs < todayMidnightMs) {
      staleTripBusIds.push(b.id);
    }
  }

  const idsToReset = [...new Set([...staleLocBusIds, ...staleTripBusIds])];
  if (idsToReset.length > 0) {
    // Persist daily reset in PostgreSQL (attendance & bus_location_history remain intact)
    await Promise.all([
      staleLocBusIds.length > 0
        ? admin.from("bus_live_locations").delete().in("bus_id", staleLocBusIds)
        : Promise.resolve(),
      admin
        .from("buses")
        .update({ trip_status: "IDLE", start_lat: null, start_lng: null })
        .in("id", idsToReset)
        .then(() => null, () => null),
    ]);
  }

  const staleSet = new Set(idsToReset);

  // Build trip_started_at lookup for active ON_ROUTE buses only.
  // When a driver stops the live trip (trip_status !== "ON_ROUTE"), live onboard count resets to 0 / capacity immediately.
  const activeTripStartMsByBus = new Map<string, number | null>();
  for (const b of typedBuses) {
    if (staleSet.has(b.id) || b.trip_status !== "ON_ROUTE") continue;
    const startMs = b.trip_started_at ? new Date(b.trip_started_at).getTime() : null;
    activeTripStartMsByBus.set(
      b.id,
      startMs !== null && !Number.isNaN(startMs) ? startMs : null
    );
  }

  // Count distinct PRESENT students boarded during the bus's currently active trip
  const boardedSets = new Map<string, Set<string>>();
  if (!attendanceRes.error && attendanceRes.data) {
    for (const row of attendanceRes.data as {
      bus_id: string | null;
      student_id: string;
      marked_at?: string | null;
      bus_boarded_at?: string | null;
    }[]) {
      if (!row.bus_id || !activeTripStartMsByBus.has(row.bus_id)) continue;
      const tripStartMs = activeTripStartMsByBus.get(row.bus_id) ?? null;
      if (tripStartMs !== null) {
        const boardTs = row.bus_boarded_at || row.marked_at;
        const boardMs = boardTs ? new Date(boardTs).getTime() : NaN;
        if (!Number.isNaN(boardMs) && boardMs < tripStartMs) {
          continue;
        }
      }
      let set = boardedSets.get(row.bus_id);
      if (!set) {
        set = new Set<string>();
        boardedSets.set(row.bus_id, set);
      }
      set.add(row.student_id);
    }
  }

  const trailByBus = new Map<string, BusTrailPoint[]>();
  for (const row of (trailRows ?? []) as {
    bus_id: string;
    lat: number;
    lng: number;
    recorded_at: string;
  }[]) {
    if (!activeTripStartMsByBus.has(row.bus_id)) continue;
    const tripStartMs = activeTripStartMsByBus.get(row.bus_id) ?? null;
    if (tripStartMs !== null) {
      const recMs = new Date(row.recorded_at).getTime();
      if (!Number.isNaN(recMs) && recMs < tripStartMs - 5000) continue;
    }
    const arr = trailByBus.get(row.bus_id) ?? [];
    arr.push({ lat: row.lat, lng: row.lng, recorded_at: row.recorded_at });
    trailByBus.set(row.bus_id, arr);
  }

  const merged: BusWithRelations[] = typedBuses.map((b) => {
    const wasStale = staleSet.has(b.id);
    const effectiveStatus = wasStale ? "IDLE" : b.trip_status;
    const busCode = parseBusCodeFromLabel(b.bus_number, b.bus_code);
    return {
      ...b,
      route_name: getBusRouteForCode(busCode, b.route_name),
      trip_status: effectiveStatus,
      start_lat: wasStale ? null : b.start_lat,
      start_lng: wasStale ? null : b.start_lng,
      trip_started_at: effectiveStatus === "ON_ROUTE" ? b.trip_started_at ?? null : null,
      capacity: b.capacity ?? 50,
      stops: stopsByBus.get(b.id) ?? [],
      live_location: effectiveStatus === "ON_ROUTE" ? (locByBus.get(b.id) ?? null) : null,
      boarded_count:
        effectiveStatus === "ON_ROUTE" ? (boardedSets.get(b.id)?.size ?? 0) : 0,
      recent_trail:
        effectiveStatus === "ON_ROUTE" ? (trailByBus.get(b.id) ?? []) : [],
    };
  });

  return { schemaReady: true, buses: merged, todayIST };
}
