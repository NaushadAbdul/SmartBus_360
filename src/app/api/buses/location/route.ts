import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateBusDeviceKey } from "@/lib/data/buses";
import { busLocationPingSchema } from "@/lib/validators/schemas";
import { CAMPUS_BUS_CORRIDORS } from "@/lib/utils/geo";
import { checkRateLimitAsync } from "@/lib/utils/rate-limit";
import { tracedApiHandler } from "@/lib/observability/telemetry";

const stopTripSchema = z.object({
  bus_id: z.string().uuid().optional(),
  bus_code: z.coerce.number().int().min(1).max(33).optional(),
  trip_status: z.enum(["IDLE", "REACHED", "MAINTENANCE"]).default("REACHED"),
});

async function resolveOrProvisionBusByCode(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  busId?: string,
  busCode?: number,
  defaults?: { driver_phone?: string | null; route_name?: string | null }
) {
  if (busId) {
    const { data } = await admin
      .from("buses")
      .select("id, bus_number, is_active, driver_profile_id, trip_status, capacity")
      .eq("id", busId)
      .maybeSingle();
    return data;
  }

  if (busCode && busCode >= 1 && busCode <= 33) {
    const formattedCode = `BUS-${String(busCode).padStart(2, "0")}`;
    const { data: existing } = await admin
      .from("buses")
      .select("id, bus_number, is_active, driver_profile_id, trip_status, capacity")
      .or(`bus_code.eq.${busCode},bus_number.eq.${formattedCode}`)
      .maybeSingle();

    if (existing) return existing;

    const fallbackRoute =
      defaults?.route_name?.trim() ||
      CAMPUS_BUS_CORRIDORS[(busCode - 1) % CAMPUS_BUS_CORRIDORS.length];

    const { data: created } = await admin
      .from("buses")
      .insert({
        bus_number: formattedCode,
        bus_code: busCode,
        route_name: fallbackRoute,
        driver_phone: defaults?.driver_phone || null,
        capacity: 50,
        device_key: generateBusDeviceKey(),
        trip_status: "IDLE",
        is_active: true,
      })
      .select("id, bus_number, is_active, driver_profile_id, trip_status, capacity")
      .single();

    return created;
  }

  return null;
}

export async function POST(request: Request) {
  return tracedApiHandler("api.buses.location.post", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF", "DRIVER"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const rl = await checkRateLimitAsync(`bus-gps:${auth.profile.id}`, 180, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "GPS ping rate limit reached. Slow down update interval." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const admin = createSupabaseAdminClient();

    // End trip gracefully
    if (body && body.action === "END_TRIP") {
      const stopParsed = stopTripSchema.safeParse(body);
      if (!stopParsed.success) {
        return NextResponse.json({ error: "Invalid bus trip payload" }, { status: 400 });
      }
      const busRow = await resolveOrProvisionBusByCode(
        admin,
        stopParsed.data.bus_id,
        stopParsed.data.bus_code
      );

      if (!busRow) {
        return NextResponse.json({ error: "Bus not found" }, { status: 404 });
      }

      const canBroadcast =
        auth.profile.role === "ADMIN" ||
        auth.profile.role === "DRIVER" ||
        Boolean(auth.profile.staff_permissions?.can_broadcast_bus) ||
        busRow.driver_profile_id === auth.profile.id;

      if (!canBroadcast) {
        return NextResponse.json(
          { error: "Not authorized to manage GPS for this bus." },
          { status: 403 }
        );
      }

      await admin
        .from("buses")
        .update({ trip_status: stopParsed.data.trip_status })
        .eq("id", busRow.id);

      return NextResponse.json({
        ok: true,
        bus_id: busRow.id,
        trip_status: stopParsed.data.trip_status,
      });
    }

    const parsed = busLocationPingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid GPS coordinates", issues: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const p = parsed.data;
    const busRow = await resolveOrProvisionBusByCode(admin, p.bus_id, p.bus_code, {
      driver_phone: p.driver_phone,
      route_name: p.route_name,
    });

    if (!busRow || !busRow.is_active) {
      return NextResponse.json(
        { error: "Bus not found or inactive." },
        { status: 404 }
      );
    }

    const canBroadcast =
      auth.profile.role === "ADMIN" ||
      auth.profile.role === "DRIVER" ||
      Boolean(auth.profile.staff_permissions?.can_broadcast_bus) ||
      busRow.driver_profile_id === auth.profile.id;

    if (!canBroadcast) {
      return NextResponse.json(
        { error: "Missing permission to broadcast live GPS for this bus." },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const nextTripStatus = p.trip_status ?? "ON_ROUTE";

    const busPatch: Record<string, unknown> = { trip_status: nextTripStatus };
    if (p.driver_phone) busPatch.driver_phone = p.driver_phone;
    if (p.route_name) busPatch.route_name = p.route_name;
    if (p.is_trip_start) {
      busPatch.start_lat = p.lat;
      busPatch.start_lng = p.lng;
    }

    const [{ data: liveLoc, error: upsertErr }] = await Promise.all([
      admin
        .from("bus_live_locations")
        .upsert(
          {
            bus_id: busRow.id,
            lat: p.lat,
            lng: p.lng,
            speed_kmh: p.speed_kmh,
            heading: p.heading ?? null,
            accuracy_m: p.accuracy_m ?? null,
            source:
              auth.profile.role === "ADMIN" && p.source === "ADMIN_SIM"
                ? "ADMIN_SIM"
                : "DRIVER_GPS",
            updated_by: auth.profile.id,
            updated_at: nowIso,
          },
          { onConflict: "bus_id" }
        )
        .select("*")
        .single(),
      admin.from("buses").update(busPatch).eq("id", busRow.id),
    ]);

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    await admin.from("bus_location_history").insert({
      bus_id: busRow.id,
      lat: p.lat,
      lng: p.lng,
      speed_kmh: p.speed_kmh,
      heading: p.heading ?? null,
      source: liveLoc.source,
      recorded_at: nowIso,
    });

    return NextResponse.json({
      ok: true,
      bus_id: busRow.id,
      bus_number: busRow.bus_number,
      trip_status: nextTripStatus,
      live_location: liveLoc,
    });
  });
}
