import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sanitizePostgrestTerm, scanAttendanceSchema } from "@/lib/validators/schemas";
import { getISTDateString, getISTTimeString } from "@/lib/utils/ist-date";
import { getCollegeSettings } from "@/lib/data/settings";
import { evaluateBarcodeWindowStatus } from "@/lib/utils/barcode-schedule";
import { checkRateLimitAsync } from "@/lib/utils/rate-limit";
import { tracedApiHandler } from "@/lib/observability/telemetry";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

export async function POST(request: Request) {
  return tracedApiHandler("api.attendance.verify", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF"], "can_scan");
    if ("errorResponse" in auth) return auth.errorResponse;

    const { profile } = auth;
    const rl = await checkRateLimitAsync(`verify:${profile.id}`, 120, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          ok: false,
          code: "RATE_LIMITED",
          message: "Too many scan attempts. Please wait a moment before scanning again.",
        },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = scanAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "INVALID_BARCODE",
          message: "Invalid scan payload or missing attendance session.",
        },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const attendanceDate = getISTDateString();
    const serverTimeIST = getISTTimeString();

    const [sessionRes, collegeSettings] = await Promise.all([
      supabaseBreaker.execute(async () => {
        return await admin
          .from("attendance_sessions")
          .select("id, name, is_active")
          .eq("id", parsed.data.session_id)
          .maybeSingle();
      }, 6000),
      getCollegeSettings(),
    ]);

    const barcodeWindow = evaluateBarcodeWindowStatus(collegeSettings);
    if (!barcodeWindow.isActive) {
      return NextResponse.json({
        ok: false,
        code: "BARCODE_INACTIVE",
        message: barcodeWindow.detailMessage,
        barcode_status: barcodeWindow,
        server_date: attendanceDate,
        server_time: serverTimeIST,
      });
    }

    const session = sessionRes.data;

    if (!session || !session.is_active) {
      return NextResponse.json({
        ok: false,
        code: "SESSION_INACTIVE",
        message: "Selected attendance session is invalid or inactive.",
        server_date: attendanceDate,
        server_time: serverTimeIST,
      });
    }

    let barcodeValue = parsed.data.barcode_value.trim();

    if (parsed.data.lookup_by_student_id) {
      const safeLookup = sanitizePostgrestTerm(barcodeValue);
      const { data: studentLookup } = await admin
        .from("students")
        .select("id, barcodes(barcode_value, status)")
        .or(`student_id.eq.${safeLookup},roll_number.eq.${safeLookup}`)
        .maybeSingle();

      const activeBc = (
        studentLookup?.barcodes as
          | { barcode_value: string; status: string }[]
          | undefined
      )?.find((b) => b.status === "ACTIVE");

      if (!studentLookup || !activeBc) {
        return NextResponse.json({
          ok: false,
          code: "NOT_FOUND",
          message: "Student not found for the entered Student ID or Roll Number.",
          server_date: attendanceDate,
          server_time: serverTimeIST,
        });
      }
      barcodeValue = activeBc.barcode_value;
    }

    const { data: barcode } = await admin
      .from("barcodes")
      .select("id, student_id, barcode_value, status")
      .eq("barcode_value", barcodeValue)
      .maybeSingle();

    if (!barcode) {
      return NextResponse.json({
        ok: false,
        code: "NOT_FOUND",
        message: "Student not found for this barcode.",
        server_date: attendanceDate,
        server_time: serverTimeIST,
      });
    }

    if (barcode.status !== "ACTIVE") {
      return NextResponse.json({
        ok: false,
        code: "INVALID_BARCODE",
        message: "This barcode has been revoked or invalidated.",
        server_date: attendanceDate,
        server_time: serverTimeIST,
      });
    }

    const [{ data: student }, existingPrimaryRes, busMetaRes] = await Promise.all([
      admin
        .from("students")
        .select(
          "id, student_id, full_name, roll_number, photo_url, year, semester, section, status, department:departments(code, name)"
        )
        .eq("id", barcode.student_id)
        .maybeSingle(),
      admin
        .from("attendance")
        .select("id, attendance_date, marked_at, status, bus_id, bus_boarded_at")
        .eq("student_id", barcode.student_id)
        .eq("attendance_date", attendanceDate)
        .eq("session_id", session.id)
        .maybeSingle(),
      parsed.data.bus_id
        ? admin
            .from("buses")
            .select("id, trip_status, trip_started_at")
            .eq("id", parsed.data.bus_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    let existing = existingPrimaryRes.data as {
      id: string;
      attendance_date: string;
      marked_at: string;
      status: string;
      bus_id?: string | null;
      bus_boarded_at?: string | null;
    } | null;

    if (
      existingPrimaryRes.error &&
      /column .* does not exist/i.test(existingPrimaryRes.error.message || "")
    ) {
      const fb = await admin
        .from("attendance")
        .select("id, attendance_date, marked_at, status, bus_id")
        .eq("student_id", barcode.student_id)
        .eq("attendance_date", attendanceDate)
        .eq("session_id", session.id)
        .maybeSingle();
      existing = fb.data;
    }

    let busMeta = busMetaRes.data as {
      id: string;
      trip_status: string;
      trip_started_at?: string | null;
    } | null;
    if (
      parsed.data.bus_id &&
      busMetaRes.error &&
      /column .* does not exist/i.test(busMetaRes.error.message || "")
    ) {
      const fbBus = await admin
        .from("buses")
        .select("id, trip_status")
        .eq("id", parsed.data.bus_id)
        .maybeSingle();
      busMeta = fbBus.data ? { ...fbBus.data, trip_started_at: null } : null;
    }

    if (!student) {
      return NextResponse.json({
        ok: false,
        code: "NOT_FOUND",
        message: "Student record not found.",
        server_date: attendanceDate,
        server_time: serverTimeIST,
      });
    }

    const dept = student.department as unknown as { code: string; name: string } | null;
    const studentDto = {
      id: student.id,
      student_id: student.student_id,
      full_name: student.full_name,
      roll_number: student.roll_number,
      photo_url: student.photo_url,
      department_code: dept?.code ?? "—",
      department_name: dept?.name ?? "—",
      year: student.year,
      semester: student.semester,
      section: student.section,
      status: student.status,
    };

    if (student.status !== "ACTIVE") {
      return NextResponse.json({
        ok: false,
        code: "STUDENT_INACTIVE",
        message: `Student is inactive (${student.status}). Attendance cannot be recorded.`,
        student: studentDto,
        server_date: attendanceDate,
        server_time: serverTimeIST,
      });
    }

    if (existing && existing.status === "PRESENT") {
      const requestedBusId = parsed.data.bus_id || null;
      const existingBusId = existing.bus_id ?? null;

      let needsNewTripBoard = false;
      if (requestedBusId) {
        if (existingBusId !== requestedBusId) {
          needsNewTripBoard = true;
        } else if (busMeta?.trip_status === "ON_ROUTE" && busMeta.trip_started_at) {
          const tripStartMs = new Date(busMeta.trip_started_at).getTime();
          const prevBoardMs = new Date(existing.bus_boarded_at || existing.marked_at).getTime();
          if (!Number.isNaN(tripStartMs) && !Number.isNaN(prevBoardMs) && prevBoardMs < tripStartMs) {
            needsNewTripBoard = true;
          }
        }
      }

      if (needsNewTripBoard) {
        return NextResponse.json({
          ok: true,
          code: "READY_TO_APPROVE",
          message:
            "Student already PRESENT in this session. Click Approve to record boarding on this bus trip.",
          barcode_value: barcode.barcode_value,
          scan_source: parsed.data.scan_source,
          session_id: session.id,
          session_name: session.name,
          server_date: attendanceDate,
          server_time: serverTimeIST,
          student: studentDto,
        });
      }

      return NextResponse.json({
        ok: false,
        code: "DUPLICATE",
        message: "ALREADY MARKED PRESENT",
        barcode_value: barcode.barcode_value,
        session_name: session.name,
        server_date: attendanceDate,
        server_time: serverTimeIST,
        student: studentDto,
        attendance: {
          id: existing.id,
          attendance_date: existing.attendance_date,
          marked_at: existing.marked_at,
          status: existing.status,
          session_name: session.name,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      code: "READY_TO_APPROVE",
      message:
        existing?.status === "ABSENT"
          ? "Currently marked ABSENT. Click Approve to update to PRESENT."
          : "Student verified. Click Approve to record PRESENT.",
      barcode_value: barcode.barcode_value,
      scan_source: parsed.data.scan_source,
      session_id: session.id,
      session_name: session.name,
      server_date: attendanceDate,
      server_time: serverTimeIST,
      student: studentDto,
    });
  });
}
