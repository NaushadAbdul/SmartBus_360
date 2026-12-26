import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { barcodeScheduleSchema, collegeSettingsSchema } from "@/lib/validators/schemas";
import { evaluateBarcodeWindowStatus } from "@/lib/utils/barcode-schedule";

const deptCreateSchema = z.object({
  action: z.literal("CREATE_DEPARTMENT"),
  code: z.string().trim().min(2).max(16).toUpperCase(),
  name: z.string().trim().min(3).max(120),
});

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const admin = createSupabaseAdminClient();
  const [{ data: settings }, { data: departments }] = await Promise.all([
    admin.from("college_settings").select("*").limit(1).maybeSingle(),
    admin.from("departments").select("*").order("code"),
  ]);

  return NextResponse.json({
    settings,
    departments: departments ?? [],
    barcode_status: evaluateBarcodeWindowStatus(settings),
  });
}

async function syncMorningEveningSessions(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  schedule: {
    morning_start_time: string;
    morning_end_time: string;
    evening_start_time: string;
    evening_end_time: string;
  }
) {
  await Promise.all([
    admin
      .from("attendance_sessions")
      .upsert(
        {
          code: "MORNING",
          name: "Morning Session",
          start_time: `${schedule.morning_start_time}:00`,
          end_time: `${schedule.morning_end_time}:00`,
          is_active: true,
          sort_order: 1,
        },
        { onConflict: "code" }
      ),
    admin
      .from("attendance_sessions")
      .upsert(
        {
          code: "EVENING",
          name: "Evening Session",
          start_time: `${schedule.evening_start_time}:00`,
          end_time: `${schedule.evening_end_time}:00`,
          is_active: true,
          sort_order: 2,
        },
        { onConflict: "code" }
      ),
  ]);
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const admin = createSupabaseAdminClient();

  if (body?.action === "UPDATE_BARCODE_SCHEDULE") {
    const parsed = barcodeScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid schedule format (use HH:MM).", issues: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { data: existing } = await admin
      .from("college_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    const schedulePatch = {
      barcode_schedule_enabled: parsed.data.barcode_schedule_enabled,
      barcode_force_active: parsed.data.barcode_force_active,
      morning_start_time: parsed.data.morning_start_time,
      morning_end_time: parsed.data.morning_end_time,
      evening_start_time: parsed.data.evening_start_time,
      evening_end_time: parsed.data.evening_end_time,
      session_mode: "MULTI" as const,
    };

    const query = existing
      ? admin
          .from("college_settings")
          .update(schedulePatch)
          .eq("id", existing.id)
          .select("*")
          .single()
      : admin.from("college_settings").insert(schedulePatch).select("*").single();

    const { data, error } = await query;
    if (error) {
      const needsMigration = /column .* does not exist/i.test(error.message || "");
      return NextResponse.json(
        {
          error: needsMigration
            ? "Database migration 007_trip_reset_and_barcode_schedule.sql must be executed in Supabase SQL Editor first."
            : error.message,
        },
        { status: 400 }
      );
    }

    await syncMorningEveningSessions(admin, parsed.data);
    revalidateTag("college-settings", "max");
    revalidateTag("academic-catalog", "max");

    return NextResponse.json({
      settings: data,
      barcode_status: evaluateBarcodeWindowStatus(data),
    });
  }

  if (body?.action === "CREATE_DEPARTMENT") {
    const parsed = deptCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid department fields" }, { status: 400 });
    }
    const { data, error } = await admin
      .from("departments")
      .insert({ code: parsed.data.code, name: parsed.data.name })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    revalidateTag("academic-catalog", "max");
    return NextResponse.json({ department: data }, { status: 201 });
  }

  const parsed = collegeSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { data: existing } = await admin
    .from("college_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  const payload: Record<string, unknown> = {
    college_name: parsed.data.college_name,
    college_short_name: parsed.data.college_short_name,
    college_address: parsed.data.college_address || null,
    logo_url: parsed.data.logo_url || null,
    session_mode: parsed.data.session_mode,
    weekly_holidays: parsed.data.weekly_holidays,
    timezone: "Asia/Kolkata",
  };
  if (parsed.data.barcode_schedule_enabled !== undefined) {
    payload.barcode_schedule_enabled = parsed.data.barcode_schedule_enabled;
  }
  if (parsed.data.barcode_force_active !== undefined) {
    payload.barcode_force_active = parsed.data.barcode_force_active;
  }
  if (parsed.data.morning_start_time) payload.morning_start_time = parsed.data.morning_start_time;
  if (parsed.data.morning_end_time) payload.morning_end_time = parsed.data.morning_end_time;
  if (parsed.data.evening_start_time) payload.evening_start_time = parsed.data.evening_start_time;
  if (parsed.data.evening_end_time) payload.evening_end_time = parsed.data.evening_end_time;

  const { data, error } = existing
    ? await admin
        .from("college_settings")
        .update(payload)
        .eq("id", existing.id)
        .select("*")
        .single()
    : await admin.from("college_settings").insert(payload).select("*").single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  revalidateTag("college-settings", "max");
  return NextResponse.json({ settings: data });
}
