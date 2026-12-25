import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { busLocationPingSchema } from "@/lib/validators/schemas";
import { checkRateLimitAsync } from "@/lib/utils/rate-limit";
import { tracedApiHandler } from "@/lib/observability/telemetry";

const stopTripSchema = z.object({
  bus_id: z.string().uuid(),
  trip_status: z.enum(["IDLE", "REACHED", "MAINTENANCE"]).default("REACHED"),
});

export async function POST(request: Request) {
  return tracedApiHandler("api.buses.location.post", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF"]);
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

    // Support ending a trip without requiring a new coordinate payload
    if (body && body.action === "END_TRIP") {
      const stopParsed = stopTripSchema.safeParse(body);
      if (!stopParsed.success) {
        return NextResponse.json({ error: "Invalid bus trip payload" }, { status: 400 });
      }
      const { data: busRow } = await admin
        .from("buses")
        .select("id, driver_profile_id")
        .eq("id", stopParsed.data.bus_id)
        .maybeSingle();

      if (!busRow) {
        return NextResponse.json({ error: "Bus not found" }, { status: 404 });
      }

      const canBroadcast =
        auth.profile.role === "ADMIN" ||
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
    const { data: busRow } = await admin
      .from("buses")
      .select("id, is_active, driver_profile_id, trip_status")
      .eq("id", p.bus_id)
      .maybeSingle();

    if (!busRow || !busRow.is_active) {
      return NextResponse.json(
        { error: "Bus not found or inactive." },
        { status: 404 }
      );
    }

    const canBroadcast =
      auth.profile.role === "ADMIN" ||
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

    const [{ data: liveLoc, error: upsertErr }] = await Promise.all([
      admin
        .from("bus_live_locations")
        .upsert(
          {
            bus_id: p.bus_id,
            lat: p.lat,
            lng: p.lng,
            speed_kmh: p.speed_kmh,
            heading: p.heading ?? null,
            accuracy_m: p.accuracy_m ?? null,
            source: auth.profile.role === "ADMIN" && p.source === "ADMIN_SIM" ? "ADMIN_SIM" : "DRIVER_GPS",
            updated_by: auth.profile.id,
            updated_at: nowIso,
          },
          { onConflict: "bus_id" }
        )
        .select("*")
        .single(),
      admin
        .from("buses")
        .update({ trip_status: nextTripStatus })
        .eq("id", p.bus_id),
    ]);

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    // Best-effort append to telemetry history
    await admin.from("bus_location_history").insert({
      bus_id: p.bus_id,
      lat: p.lat,
      lng: p.lng,
      speed_kmh: p.speed_kmh,
      heading: p.heading ?? null,
      source: liveLoc.source,
      recorded_at: nowIso,
    });

    return NextResponse.json({
      ok: true,
      trip_status: nextTripStatus,
      live_location: liveLoc,
    });
  });
}
