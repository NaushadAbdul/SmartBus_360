import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { checkRateLimitAsync } from "@/lib/utils/rate-limit";

function timingSafeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Hardware GPS / Traccar Client webhook endpoint.
 * Supports JSON POST or Traccar query-string pings authenticated via x-device-key / ?key=.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const sp = request.nextUrl.searchParams;
  const body = await request.json().catch(() => ({} as Record<string, unknown>));

  const deviceKey =
    request.headers.get("x-device-key")?.trim() ||
    sp.get("key")?.trim() ||
    (typeof body.device_key === "string" ? body.device_key.trim() : "");

  if (!deviceKey) {
    return NextResponse.json({ error: "Missing device_key" }, { status: 401 });
  }

  const rl = await checkRateLimitAsync(`bus-telemetry:${deviceKey}`, 240, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Telemetry rate limit exceeded" }, { status: 429 });
  }

  const latRaw = body.lat ?? sp.get("lat");
  const lngRaw = body.lng ?? body.lon ?? sp.get("lng") ?? sp.get("lon");
  const speedRaw = body.speed_kmh ?? body.speed ?? sp.get("speed") ?? 0;
  const headingRaw = body.heading ?? body.bearing ?? sp.get("bearing") ?? null;

  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  const speedKmh = Math.max(0, Math.min(200, Number(speedRaw) || 0));
  const heading =
    headingRaw !== null && headingRaw !== undefined && headingRaw !== ""
      ? Number(headingRaw)
      : null;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json({ error: "Invalid lat/lng coordinates" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: busRow } = await admin
    .from("buses")
    .select("id, device_key, is_active")
    .eq("device_key", deviceKey)
    .maybeSingle();

  if (!busRow || !busRow.device_key || !timingSafeMatch(deviceKey, busRow.device_key)) {
    return NextResponse.json({ error: "Invalid hardware device key" }, { status: 403 });
  }

  if (!busRow.is_active) {
    return NextResponse.json({ error: "Bus is inactive" }, { status: 403 });
  }

  const nowIso = new Date().toISOString();
  const [{ error: upsertErr }] = await Promise.all([
    admin.from("bus_live_locations").upsert(
      {
        bus_id: busRow.id,
        lat,
        lng,
        speed_kmh: speedKmh,
        heading: Number.isFinite(heading) ? heading : null,
        source: "HARDWARE_GPS",
        updated_at: nowIso,
      },
      { onConflict: "bus_id" }
    ),
    admin.from("buses").update({ trip_status: "ON_ROUTE" }).eq("id", busRow.id),
  ]);

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  await admin.from("bus_location_history").insert({
    bus_id: busRow.id,
    lat,
    lng,
    speed_kmh: speedKmh,
    heading: Number.isFinite(heading) ? heading : null,
    source: "HARDWARE_GPS",
    recorded_at: nowIso,
  });

  return NextResponse.json({ ok: true, bus_id: busRow.id, recorded_at: nowIso });
}
