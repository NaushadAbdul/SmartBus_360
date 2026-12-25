import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateBusDeviceKey } from "@/lib/data/buses";
import { busUpdateSchema, uuidSchema } from "@/lib/validators/schemas";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid bus ID" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = busUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const admin = createSupabaseAdminClient();

  const updateData: Record<string, unknown> = {};
  if (payload.bus_number !== undefined) updateData.bus_number = payload.bus_number;
  if (payload.route_name !== undefined) updateData.route_name = payload.route_name;
  if (payload.vehicle_reg_no !== undefined)
    updateData.vehicle_reg_no = payload.vehicle_reg_no || null;
  if (payload.driver_name !== undefined)
    updateData.driver_name = payload.driver_name || null;
  if (payload.driver_phone !== undefined)
    updateData.driver_phone = payload.driver_phone || null;
  if (payload.driver_profile_id !== undefined)
    updateData.driver_profile_id = payload.driver_profile_id || null;
  if (payload.trip_status !== undefined) updateData.trip_status = payload.trip_status;
  if (payload.is_active !== undefined) updateData.is_active = payload.is_active;
  if (payload.regenerate_device_key) {
    updateData.device_key = generateBusDeviceKey();
  }

  let updatedBus = null;
  if (Object.keys(updateData).length > 0) {
    const { data, error } = await admin
      .from("buses")
      .update(updateData)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      const status = error.code === "23505" ? 409 : 500;
      return NextResponse.json({ error: error.message }, { status });
    }
    if (!data) {
      return NextResponse.json({ error: "Bus not found" }, { status: 404 });
    }
    updatedBus = data;
  } else {
    const { data } = await admin.from("buses").select("*").eq("id", id).maybeSingle();
    if (!data) {
      return NextResponse.json({ error: "Bus not found" }, { status: 404 });
    }
    updatedBus = data;
  }

  if (payload.stops) {
    await admin.from("bus_stops").delete().eq("bus_id", id);
    if (payload.stops.length > 0) {
      const rows = payload.stops.map((s, idx) => ({
        bus_id: id,
        stop_name: s.stop_name,
        stop_order: s.stop_order || idx + 1,
        lat: s.lat,
        lng: s.lng,
        scheduled_time: s.scheduled_time || null,
      }));
      const { error: stopErr } = await admin.from("bus_stops").insert(rows);
      if (stopErr) {
        return NextResponse.json({ error: stopErr.message }, { status: 400 });
      }
    }
  }

  const [{ data: stops }, { data: liveLoc }] = await Promise.all([
    admin.from("bus_stops").select("*").eq("bus_id", id).order("stop_order", { ascending: true }),
    admin.from("bus_live_locations").select("*").eq("bus_id", id).maybeSingle(),
  ]);

  return NextResponse.json({
    bus: {
      ...updatedBus,
      stops: stops ?? [],
      live_location: liveLoc ?? null,
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid bus ID" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("buses").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
