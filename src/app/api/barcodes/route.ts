import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateOpaqueBarcodeValue } from "@/lib/utils/barcode";
import { tracedApiHandler } from "@/lib/observability/telemetry";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

const regenerateSchema = z.object({
  student_id: z.string().uuid(),
});

export async function GET(request: NextRequest) {
  return tracedApiHandler("api.barcodes.get", request, async () => {
    const auth = await requireApiRole(["ADMIN"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const { searchParams } = request.nextUrl;
    const statusFilter = searchParams.get("status") || "ALL";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 24));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("barcodes")
      .select(
        `
        *,
        student:students(id, student_id, full_name, roll_number, year, section, status, photo_url, department:departments(code, name))
      `,
        { count: "exact" }
      )
      .order("created_at", { ascending: false })
      .range(from, to);

    if (statusFilter === "ACTIVE" || statusFilter === "REVOKED") {
      query = query.eq("status", statusFilter);
    }

    const { data, count, error } = await supabaseBreaker.execute(async () => {
      return await query;
    }, 8000);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const total = count ?? (data?.length ?? 0);
    return NextResponse.json({
      barcodes: data ?? [],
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
  return tracedApiHandler("api.barcodes.post", request, async () => {
    const auth = await requireApiRole(["ADMIN"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = regenerateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid student UUID required" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();

    await admin
      .from("barcodes")
      .update({ status: "REVOKED" })
      .eq("student_id", parsed.data.student_id)
      .eq("status", "ACTIVE");

    const barcodeValue = generateOpaqueBarcodeValue();
    const { data: created, error } = await admin
      .from("barcodes")
      .insert({
        student_id: parsed.data.student_id,
        barcode_value: barcodeValue,
        barcode_format: "CODE128",
        status: "ACTIVE",
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ barcode: created }, { status: 201 });
  });
}
