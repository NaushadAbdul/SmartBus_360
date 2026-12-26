import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateBusDeviceKey, getBusFleet } from "@/lib/data/buses";
import { busCreateSchema } from "@/lib/validators/schemas";
import { tracedApiHandler } from "@/lib/observability/telemetry";

export async function GET(request: Request) {
  return tracedApiHandler("api.buses.get", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF", "STUDENT", "DRIVER"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const isAdmin = auth.profile.role === "ADMIN";
    const result = await getBusFleet({
      includeInactive: isAdmin,
      includeDeviceKey: isAdmin,
    });

    return NextResponse.json(
      { ...result, resetsAt: "00:00 IST" },
      { headers: { "Cache-Control": "no-store" } }
    );
  });
}

export async function POST(request: Request) {
  return tracedApiHandler("api.buses.post", request, async () => {
    const auth = await requireApiRole(["ADMIN"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = busCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();
    const deviceKey = generateBusDeviceKey();

    const { data: createdBus, error: busErr } = await admin
      .from("buses")
      .insert({
        bus_number: payload.bus_number,
        bus_code: payload.bus_code ?? null,
        route_name: payload.route_name,
        vehicle_reg_no: payload.vehicle_reg_no || null,
        driver_name: payload.driver_name || null,
        driver_phone: payload.driver_phone || null,
        driver_profile_id: payload.driver_profile_id || null,
        capacity: payload.capacity ?? 50,
        device_key: deviceKey,
        trip_status: payload.trip_status,
        is_active: payload.is_active,
      })
      .select("*")
      .single();

    if (busErr || !createdBus) {
      const status = busErr?.code === "23505" ? 409 : 500;
      return NextResponse.json(
        { error: busErr?.message || "Failed to create bus record." },
        { status }
      );
    }

    let createdStops: unknown[] = [];
    if (payload.stops.length > 0) {
      const rows = payload.stops.map((s, idx) => ({
        bus_id: createdBus.id,
        stop_name: s.stop_name,
        stop_order: s.stop_order || idx + 1,
        lat: s.lat,
        lng: s.lng,
        scheduled_time: s.scheduled_time || null,
      }));
      const { data: stopData, error: stopErr } = await admin
        .from("bus_stops")
        .insert(rows)
        .select("*")
        .order("stop_order", { ascending: true });

      if (stopErr) {
        await admin.from("buses").delete().eq("id", createdBus.id);
        return NextResponse.json({ error: stopErr.message }, { status: 400 });
      }
      createdStops = stopData ?? [];
    }

    return NextResponse.json(
      {
        bus: {
          ...createdBus,
          stops: createdStops,
          live_location: null,
        },
      },
      { status: 201 }
    );
  });
}
