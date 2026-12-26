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
import { executeIdempotent } from "@/lib/resilience/idempotency";
import { enqueueBackgroundJob } from "@/lib/resilience/job-queue";
import { cacheInvalidatePrefix } from "@/lib/cache/redis";

export async function POST(request: Request) {
  return tracedApiHandler("api.attendance.scan", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF"], "can_scan");
    if ("errorResponse" in auth) return auth.errorResponse;

    const { profile } = auth;
    const rl = await checkRateLimitAsync(`scan:${profile.id}`, 90, 60_000);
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

    const idempotencyKey = request.headers.get("idempotency-key");
    const outcome = await executeIdempotent(
      `scan:${profile.id}`,
      idempotencyKey,
      120,
      async () => {
        const admin = createSupabaseAdminClient();
        const attendanceDate = getISTDateString();
        const serverTimeIST = getISTTimeString();
        const collegeSettings = await getCollegeSettings();
        const barcodeWindow = evaluateBarcodeWindowStatus(collegeSettings);

        if (!barcodeWindow.isActive) {
          return {
            status: 200,
            body: {
              ok: false,
              code: "BARCODE_INACTIVE",
              message: barcodeWindow.detailMessage,
              barcode_status: barcodeWindow,
              server_date: attendanceDate,
              server_time: serverTimeIST,
            },
          };
        }

        let barcodeValue = parsed.data.barcode_value.trim();

        if (parsed.data.lookup_by_student_id) {
          const safeLookup = sanitizePostgrestTerm(barcodeValue);
          const { data: studentLookup } = await supabaseBreaker.execute(async () => {
            return await admin
              .from("students")
              .select("id, barcodes(barcode_value, status)")
              .or(`student_id.eq.${safeLookup},roll_number.eq.${safeLookup}`)
              .maybeSingle();
          }, 8000);

          const activeBc = (
            studentLookup?.barcodes as
              | { barcode_value: string; status: string }[]
              | undefined
          )?.find((b) => b.status === "ACTIVE");

          if (!studentLookup || !activeBc) {
            enqueueBackgroundJob("log-scan-not-found", async () => {
              await admin.from("scan_logs").insert({
                barcode_value: barcodeValue,
                session_id: parsed.data.session_id,
                attendance_date: attendanceDate,
                scanned_by: profile.id,
                result: "NOT_FOUND",
                failure_reason: "Manual Student ID / Roll Number not found",
                scan_source: parsed.data.scan_source,
              });
            });

            return {
              status: 200,
              body: {
                ok: false,
                code: "NOT_FOUND",
                message: "Student not found for the entered Student ID or Roll Number.",
                server_date: attendanceDate,
                server_time: serverTimeIST,
              },
            };
          }

          barcodeValue = activeBc.barcode_value;
        }

        const { data: rpcResult, error: rpcError } =
          await supabaseBreaker.execute(async () => {
            return await admin.rpc("record_barcode_attendance", {
              p_barcode_value: barcodeValue,
              p_session_id: parsed.data.session_id,
              p_scanned_by: profile.id,
              p_attendance_date: attendanceDate,
              p_scan_source: parsed.data.scan_source,
            });
          }, 8000);

        if (rpcError) {
          return {
            status: 500,
            body: {
              ok: false,
              code: "ERROR",
              message: rpcError.message || "Failed to process barcode scan.",
            },
          };
        }

        const resultObj = rpcResult as {
          ok?: boolean;
          code?: string;
          message?: string;
          attendance?: {
            id: string;
            attendance_date: string;
            marked_at: string;
            status: string;
            session_name: string;
          };
          student?: { id: string };
        };

        if (
          resultObj?.code === "DUPLICATE" &&
          resultObj.attendance?.status === "ABSENT" &&
          resultObj.attendance?.id &&
          resultObj.student?.id
        ) {
          const nowIso = new Date().toISOString();
          const { data: updated } = await admin
            .from("attendance")
            .update({
              status: "PRESENT",
              marked_by: profile.id,
              marked_at: nowIso,
              source: "BARCODE_SCAN",
            })
            .eq("id", resultObj.attendance.id)
            .select("id, attendance_date, marked_at, status")
            .single();

          if (updated) {
            if (parsed.data.bus_id) {
              const boardRes = await admin
                .from("attendance")
                .update({
                  bus_id: parsed.data.bus_id,
                  bus_boarded_at: nowIso,
                })
                .eq("id", updated.id);
              if (
                boardRes.error &&
                /column .* does not exist/i.test(boardRes.error.message || "")
              ) {
                await admin
                  .from("attendance")
                  .update({ bus_id: parsed.data.bus_id })
                  .eq("id", updated.id);
              }
            }
            enqueueBackgroundJob("audit-and-cache-on-upgrade", async () => {
              await admin.from("attendance_audit_logs").insert({
                attendance_id: updated.id,
                student_id: resultObj.student!.id,
                attendance_date: updated.attendance_date,
                session_id: parsed.data.session_id,
                previous_status: "ABSENT",
                new_status: "PRESENT",
                changed_by: profile.id,
                change_reason: "Barcode verified and approved by admin",
              });
              await cacheInvalidatePrefix("cache:admin-dashboard");
              await cacheInvalidatePrefix("cache:reports");
            });

            return {
              status: 200,
              body: {
                ...resultObj,
                ok: true,
                code: "SUCCESS",
                message: "Attendance marked PRESENT",
                attendance: {
                  ...resultObj.attendance,
                  marked_at: updated.marked_at,
                  status: "PRESENT",
                },
                server_date: attendanceDate,
                server_time: serverTimeIST,
              },
            };
          }
        }

        // Handle students who already marked PRESENT in this session (assign, switch, or board new trip)
        if (
          parsed.data.bus_id &&
          resultObj?.code === "DUPLICATE" &&
          resultObj.attendance?.status === "PRESENT" &&
          resultObj.attendance?.id
        ) {
          const nowIso = new Date().toISOString();
          const [{ data: currentRow, error: curErr }, { data: busMeta, error: busErr }] =
            await Promise.all([
              admin
                .from("attendance")
                .select("id, bus_id, marked_at, bus_boarded_at")
                .eq("id", resultObj.attendance.id)
                .maybeSingle(),
              admin
                .from("buses")
                .select("id, trip_status, trip_started_at")
                .eq("id", parsed.data.bus_id)
                .maybeSingle(),
            ]);

          let resolvedRow = currentRow as {
            id: string;
            bus_id: string | null;
            marked_at: string;
            bus_boarded_at?: string | null;
          } | null;

          if (curErr && /column .* does not exist/i.test(curErr.message || "")) {
            const fbRow = await admin
              .from("attendance")
              .select("id, bus_id, marked_at")
              .eq("id", resultObj.attendance.id)
              .maybeSingle();
            resolvedRow = fbRow.data;
          }

          let resolvedBus = busMeta as {
            id: string;
            trip_status: string;
            trip_started_at?: string | null;
          } | null;
          if (busErr && /column .* does not exist/i.test(busErr.message || "")) {
            const fbBus = await admin
              .from("buses")
              .select("id, trip_status")
              .eq("id", parsed.data.bus_id)
              .maybeSingle();
            resolvedBus = fbBus.data ? { ...fbBus.data, trip_started_at: null } : null;
          }

          let allowTripBoardUpdate = false;
          if (resolvedRow) {
            if (resolvedRow.bus_id !== parsed.data.bus_id) {
              allowTripBoardUpdate = true;
            } else if (resolvedBus?.trip_status === "ON_ROUTE" && resolvedBus.trip_started_at) {
              const tripStartMs = new Date(resolvedBus.trip_started_at).getTime();
              const prevBoardMs = new Date(
                resolvedRow.bus_boarded_at || resolvedRow.marked_at
              ).getTime();
              if (
                !Number.isNaN(tripStartMs) &&
                !Number.isNaN(prevBoardMs) &&
                prevBoardMs < tripStartMs
              ) {
                allowTripBoardUpdate = true;
              }
            }
          }

          if (resolvedRow && allowTripBoardUpdate) {
            const upd = await admin
              .from("attendance")
              .update({ bus_id: parsed.data.bus_id, bus_boarded_at: nowIso })
              .eq("id", resolvedRow.id);

            if (upd.error && /column .* does not exist/i.test(upd.error.message || "")) {
              await admin
                .from("attendance")
                .update({ bus_id: parsed.data.bus_id })
                .eq("id", resolvedRow.id);
            }

            enqueueBackgroundJob("invalidate-cache-on-bus-board", async () => {
              await cacheInvalidatePrefix("cache:admin-dashboard");
              await cacheInvalidatePrefix("cache:reports");
            });

            return {
              status: 200,
              body: {
                ...resultObj,
                ok: true,
                code: "SUCCESS",
                message: "Bus boarding updated (Attendance PRESENT)",
                server_date: attendanceDate,
                server_time: serverTimeIST,
              },
            };
          }
        }

        // Link approved barcode boarding to selected college bus when provided
        if (parsed.data.bus_id && resultObj?.attendance?.id && resultObj?.code === "SUCCESS") {
          const nowIso = new Date().toISOString();
          const upd = await admin
            .from("attendance")
            .update({ bus_id: parsed.data.bus_id, bus_boarded_at: nowIso })
            .eq("id", resultObj.attendance.id);

          if (upd.error && /column .* does not exist/i.test(upd.error.message || "")) {
            await admin
              .from("attendance")
              .update({ bus_id: parsed.data.bus_id })
              .eq("id", resultObj.attendance.id);
          }
        }

        if (resultObj?.ok) {
          enqueueBackgroundJob("invalidate-cache-on-scan", async () => {
            await cacheInvalidatePrefix("cache:admin-dashboard");
            await cacheInvalidatePrefix("cache:reports");
          });
        }

        return {
          status: 200,
          body: {
            ...resultObj,
            server_date: attendanceDate,
            server_time: serverTimeIST,
          },
        };
      }
    );

    const res = NextResponse.json(outcome.body, { status: outcome.status });
    if (outcome.replayed) res.headers.set("X-Idempotent-Replay", "true");
    return res;
  });
}
