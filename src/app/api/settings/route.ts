import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { collegeSettingsSchema } from "@/lib/validators/schemas";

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

  return NextResponse.json({ settings, departments: departments ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const admin = createSupabaseAdminClient();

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

  const payload = {
    college_name: parsed.data.college_name,
    college_short_name: parsed.data.college_short_name,
    college_address: parsed.data.college_address || null,
    logo_url: parsed.data.logo_url || null,
    session_mode: parsed.data.session_mode,
    weekly_holidays: parsed.data.weekly_holidays,
    timezone: "Asia/Kolkata",
  };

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
