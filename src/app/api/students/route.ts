import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sanitizePostgrestTerm, studentCreateSchema } from "@/lib/validators/schemas";
import { generateOpaqueBarcodeValue } from "@/lib/utils/barcode";
import { tracedApiHandler } from "@/lib/observability/telemetry";
import { checkRateLimitAsync } from "@/lib/utils/rate-limit";
import { executeIdempotent } from "@/lib/resilience/idempotency";
import { enqueueBackgroundJob } from "@/lib/resilience/job-queue";
import { cacheInvalidatePrefix } from "@/lib/cache/redis";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";
import { normalizeRegNo } from "@/lib/auth/transport-roster";
import { getBusRouteForCode } from "@/lib/utils/geo";

export async function GET(request: NextRequest) {
  return tracedApiHandler("api.students.get", request, async () => {
    const auth = await requireApiRole(["ADMIN", "STAFF"], "can_view_attendance");
    if ("errorResponse" in auth) return auth.errorResponse;

    const admin = createSupabaseAdminClient();
    const { searchParams } = request.nextUrl;
    const q = searchParams.get("q")?.trim() || "";
    const departmentId = searchParams.get("department_id") || "";
    const year = searchParams.get("year") || "";
    const section = searchParams.get("section")?.trim().toUpperCase() || "";
    const status = searchParams.get("status") || "";

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 25));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = admin
      .from("students")
      .select(
        `
        *,
        department:departments(*),
        academic_year:academic_years(*),
        barcodes(*)
      `,
        { count: "exact" }
      )
      .order("created_at", { ascending: false })
      .range(from, to);

    if (departmentId) query = query.eq("department_id", departmentId);
    if (year) query = query.eq("year", Number(year));
    if (section) query = query.eq("section", section);
    if (status) query = query.eq("status", status);
    if (q) {
      const safeQ = sanitizePostgrestTerm(q);
      if (safeQ) {
        query = query.or(
          `full_name.ilike.%${safeQ}%,student_id.ilike.%${safeQ}%,roll_number.ilike.%${safeQ}%,email.ilike.%${safeQ}%`
        );
      }
    }

    const { data, count, error } = await supabaseBreaker.execute(async () => {
      return await query;
    }, 8000);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const total = count ?? (data?.length ?? 0);
    return NextResponse.json({
      students: data ?? [],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  });
}

export async function POST(request: Request) {
  return tracedApiHandler("api.students.post", request, async () => {
    const auth = await requireApiRole(["ADMIN"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const rl = await checkRateLimitAsync(`create-student:${auth.profile.id}`, 40, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait before registering more students." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = studentCreateSchema.safeParse(body);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      const firstMsg = Object.values(fieldErrors).flat()[0] || "Validation failed";
      return NextResponse.json(
        {
          error: firstMsg,
          issues: fieldErrors,
        },
        { status: 400 }
      );
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    const outcome = await executeIdempotent(
      `student-create:${auth.profile.id}`,
      idempotencyKey,
      300,
      async () => {
        const payload = parsed.data;
        const admin = createSupabaseAdminClient();

        const safeRoll = sanitizePostgrestTerm(payload.roll_number);
        const { data: dupes } = await admin
          .from("students")
          .select("student_id, roll_number, email")
          .or(
            `student_id.eq.${payload.student_id},roll_number.eq.${safeRoll},email.eq.${payload.email}`
          );

        if (dupes && dupes.length > 0) {
          const conflicts: string[] = [];
          for (const d of dupes) {
            if (d.student_id === payload.student_id) conflicts.push("Student ID");
            if (d.roll_number === payload.roll_number) conflicts.push("Roll Number");
            if (d.email === payload.email) conflicts.push("Email Address");
          }
          return {
            status: 409,
            body: {
              error: `Duplicate value for: ${[...new Set(conflicts)].join(", ")}`,
            },
          };
        }

        let userId: string | null = null;
        const initialPassword = payload.portal_password?.trim();
        const appOrigin =
          process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
          (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : new URL(request.url).origin);

        if (payload.send_verification_email) {
          const { data: invited, error: inviteErr } =
            await admin.auth.admin.inviteUserByEmail(payload.email, {
              redirectTo: `${appOrigin}/auth/callback`,
              data: { full_name: payload.full_name, role: "STUDENT" },
            });

          if (inviteErr || !invited.user) {
            return {
              status: 400,
              body: {
                error:
                  inviteErr?.message || "Failed to send verification email to student",
              },
            };
          }

          userId = invited.user.id;
          if (initialPassword) {
            await admin.auth.admin.updateUserById(userId, {
              password: initialPassword,
            });
          }

          const { error: profErr } = await admin.from("profiles").insert({
            id: userId,
            email: payload.email,
            full_name: payload.full_name,
            role: "STUDENT",
            is_active: payload.status === "ACTIVE",
          });

          if (profErr) {
            await admin.auth.admin.deleteUser(userId);
            return { status: 500, body: { error: profErr.message } };
          }
        } else if (initialPassword) {
          const { data: authUser, error: authErr } =
            await admin.auth.admin.createUser({
              email: payload.email,
              password: initialPassword,
              email_confirm: true,
              user_metadata: {
                full_name: payload.full_name,
                role: "STUDENT",
              },
            });

          if (authErr || !authUser.user) {
            return {
              status: 400,
              body: {
                error:
                  authErr?.message || "Unable to provision student login account",
              },
            };
          }

          userId = authUser.user.id;

          const { error: profErr } = await admin.from("profiles").insert({
            id: userId,
            email: payload.email,
            full_name: payload.full_name,
            role: "STUDENT",
            is_active: payload.status === "ACTIVE",
          });

          if (profErr) {
            await admin.auth.admin.deleteUser(userId);
            return { status: 500, body: { error: profErr.message } };
          }
        }

        const busNumber = payload.bus_number ?? null;
        const busRoute =
          busNumber !== null
            ? payload.bus_route?.trim() || getBusRouteForCode(busNumber)
            : null;
        const busStop =
          busNumber !== null ? payload.bus_stop?.trim() || null : null;

        const baseStudentInsert = {
          user_id: userId,
          student_id: payload.student_id,
          full_name: payload.full_name,
          roll_number: payload.roll_number,
          email: payload.email,
          phone: payload.phone,
          photo_url: payload.photo_url || null,
          department_id: payload.department_id,
          academic_year_id: payload.academic_year_id,
          year: payload.year,
          semester: payload.semester,
          section: payload.section,
          date_of_birth: payload.date_of_birth || null,
          admission_year: payload.admission_year,
          status: payload.status,
        };

        let { data: student, error: stuErr } = await admin
          .from("students")
          .insert({
            ...baseStudentInsert,
            ...(busNumber !== null
              ? { bus_number: busNumber, bus_route: busRoute, bus_stop: busStop }
              : {}),
          })
          .select("*")
          .single();

        if (stuErr && /column .* does not exist/i.test(stuErr.message || "")) {
          const fallbackRes = await admin
            .from("students")
            .insert(baseStudentInsert)
            .select("*")
            .single();
          student = fallbackRes.data;
          stuErr = fallbackRes.error;
        }

        if (stuErr || !student) {
          if (userId) {
            await admin.auth.admin.deleteUser(userId);
          }
          return {
            status: 500,
            body: { error: stuErr?.message || "Failed to create student record" },
          };
        }

        if (busNumber !== null) {
          const normReg = normalizeRegNo(payload.roll_number || payload.student_id);
          const regNo = (payload.roll_number || payload.student_id)
            .trim()
            .toUpperCase();
          if (normReg) {
            await admin
              .from("transport_roster")
              .upsert(
                {
                  reg_no: regNo,
                  norm_reg: normReg,
                  full_name: payload.full_name.trim(),
                  bus_number: busNumber,
                  route_name: busRoute,
                  stop_name: busStop,
                  is_active: payload.status === "ACTIVE",
                },
                { onConflict: "norm_reg" }
              )
              .then(() => null);
          }
        }

        let barcodeRecord = null;
        let lastBarcodeError = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          const barcodeValue = generateOpaqueBarcodeValue();
          const { data: bc, error: bcErr } = await admin
            .from("barcodes")
            .insert({
              student_id: student.id,
              barcode_value: barcodeValue,
              barcode_format: "CODE128",
              status: "ACTIVE",
            })
            .select("*")
            .single();

          if (!bcErr && bc) {
            barcodeRecord = bc;
            break;
          }
          lastBarcodeError = bcErr;
        }

        if (!barcodeRecord) {
          await admin.from("students").delete().eq("id", student.id);
          if (userId) await admin.auth.admin.deleteUser(userId);
          return {
            status: 500,
            body: {
              error:
                lastBarcodeError?.message || "Failed to generate student barcode",
            },
          };
        }

        enqueueBackgroundJob("invalidate-dashboard-on-student-create", async () => {
          await cacheInvalidatePrefix("cache:admin-dashboard");
          await cacheInvalidatePrefix("cache:reports");
        });

        return {
          status: 201,
          body: {
            student: {
              ...student,
              barcodes: [barcodeRecord],
            },
            barcode: barcodeRecord,
          },
        };
      }
    );

    const res = NextResponse.json(outcome.body, { status: outcome.status });
    if (outcome.replayed) res.headers.set("X-Idempotent-Replay", "true");
    return res;
  });
}
