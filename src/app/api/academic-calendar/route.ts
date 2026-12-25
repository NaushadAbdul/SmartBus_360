import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { calendarDaySchema, finalizeDaySchema } from "@/lib/validators/schemas";
import { getISTDateString } from "@/lib/utils/ist-date";

const academicYearCreateSchema = z.object({
  action: z.literal("CREATE_YEAR"),
  label: z.string().trim().min(4).max(30),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  is_current: z.boolean().default(false),
});

const sessionCreateSchema = z.object({
  action: z.literal("UPSERT_SESSION"),
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  name: z.string().trim().min(2).max(60),
  start_time: z.string().optional().nullable(),
  end_time: z.string().optional().nullable(),
  is_active: z.boolean().default(true),
  is_default: z.boolean().default(false),
});

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const admin = createSupabaseAdminClient();
  const [{ data: years }, { data: days }, { data: sessions }] = await Promise.all([
    admin.from("academic_years").select("*").order("start_date", { ascending: false }),
    admin.from("academic_calendar").select("*").order("calendar_date", { ascending: false }),
    admin.from("attendance_sessions").select("*").order("sort_order"),
  ]);

  return NextResponse.json({
    academicYears: years ?? [],
    calendarDays: days ?? [],
    sessions: sessions ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const admin = createSupabaseAdminClient();

  if (body?.action === "CREATE_YEAR") {
    const parsed = academicYearCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid academic year data" }, { status: 400 });
    }
    if (parsed.data.is_current) {
      await admin.from("academic_years").update({ is_current: false }).eq("is_current", true);
    }
    const { data, error } = await admin
      .from("academic_years")
      .insert({
        label: parsed.data.label,
        start_date: parsed.data.start_date,
        end_date: parsed.data.end_date,
        is_current: parsed.data.is_current,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    revalidateTag("academic-catalog", "max");
    return NextResponse.json({ academicYear: data }, { status: 201 });
  }

  if (body?.action === "UPSERT_SESSION") {
    const parsed = sessionCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid session data" }, { status: 400 });
    }
    if (parsed.data.is_default) {
      await admin.from("attendance_sessions").update({ is_default: false }).eq("is_default", true);
    }
    const payload = {
      code: parsed.data.code,
      name: parsed.data.name,
      start_time: parsed.data.start_time || null,
      end_time: parsed.data.end_time || null,
      is_active: parsed.data.is_active,
      is_default: parsed.data.is_default,
    };

    const { data, error } = parsed.data.id
      ? await admin
          .from("attendance_sessions")
          .update(payload)
          .eq("id", parsed.data.id)
          .select("*")
          .single()
      : await admin.from("attendance_sessions").insert(payload).select("*").single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    revalidateTag("academic-catalog", "max");
    return NextResponse.json({ session: data });
  }

  if (body?.action === "FINALIZE_DAY") {
    const parsed = finalizeDaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid finalize payload" }, { status: 400 });
    }

    const todayIST = getISTDateString();
    if (parsed.data.calendar_date > todayIST) {
      return NextResponse.json(
        { error: "Cannot finalize a future date." },
        { status: 400 }
      );
    }

    const { data: existingCal } = await admin
      .from("academic_calendar")
      .select("*")
      .eq("academic_year_id", parsed.data.academic_year_id)
      .eq("calendar_date", parsed.data.calendar_date)
      .maybeSingle();

    if (
      existingCal &&
      ["WEEKLY_HOLIDAY", "PUBLIC_HOLIDAY", "COLLEGE_HOLIDAY"].includes(existingCal.day_type)
    ) {
      return NextResponse.json(
        { error: "Cannot mark absences on a holiday / non-working day." },
        { status: 400 }
      );
    }

    // Upsert calendar day as finalized WORKING day
    await admin.from("academic_calendar").upsert(
      {
        academic_year_id: parsed.data.academic_year_id,
        calendar_date: parsed.data.calendar_date,
        day_type: existingCal?.day_type ?? "WORKING",
        title: existingCal?.title ?? "Regular Working Day",
        is_finalized: true,
        finalized_at: new Date().toISOString(),
        finalized_by: auth.profile.id,
      },
      { onConflict: "academic_year_id,calendar_date" }
    );

    // Fetch all active students & existing attendance on that date+session
    const [{ data: activeStudents }, { data: presentRows }] = await Promise.all([
      admin.from("students").select("id").eq("status", "ACTIVE"),
      admin
        .from("attendance")
        .select("student_id")
        .eq("attendance_date", parsed.data.calendar_date)
        .eq("session_id", parsed.data.session_id),
    ]);

    const alreadyMarked = new Set((presentRows ?? []).map((r) => r.student_id));
    const missingStudents = (activeStudents ?? []).filter((s) => !alreadyMarked.has(s.id));

    if (missingStudents.length > 0) {
      await admin.from("attendance").upsert(
        missingStudents.map((s) => ({
          student_id: s.id,
          attendance_date: parsed.data.calendar_date,
          session_id: parsed.data.session_id,
          status: "ABSENT" as const,
          marked_by: auth.profile.id,
          marked_at: new Date().toISOString(),
          source: "FINALIZATION" as const,
        })),
        { onConflict: "student_id,attendance_date,session_id", ignoreDuplicates: true }
      );
    }

    return NextResponse.json({
      ok: true,
      finalizedDate: parsed.data.calendar_date,
      absencesGenerated: missingStudents.length,
    });
  }

  // Default: Upsert calendar day entry
  const parsedDay = calendarDaySchema.safeParse(body);
  if (!parsedDay.success) {
    return NextResponse.json({ error: "Invalid calendar day entry" }, { status: 400 });
  }

  const { data: savedDay, error: saveErr } = await admin
    .from("academic_calendar")
    .upsert(
      {
        academic_year_id: parsedDay.data.academic_year_id,
        calendar_date: parsedDay.data.calendar_date,
        day_type: parsedDay.data.day_type,
        title: parsedDay.data.title || null,
        notes: parsedDay.data.notes || null,
      },
      { onConflict: "academic_year_id,calendar_date" }
    )
    .select("*")
    .single();

  if (saveErr) return NextResponse.json({ error: saveErr.message }, { status: 400 });
  return NextResponse.json({ calendarDay: savedDay });
}
