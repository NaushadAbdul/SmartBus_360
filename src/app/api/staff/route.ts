import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { staffCreateSchema, uuidSchema } from "@/lib/validators/schemas";

const staffUpdateSchema = z.object({
  id: z.string().uuid(),
  is_active: z.boolean().optional(),
  staff_permissions: z
    .object({
      can_scan: z.boolean(),
      can_view_attendance: z.boolean(),
      can_correct_attendance: z.boolean(),
      can_view_reports: z.boolean(),
      can_broadcast_bus: z.boolean().optional(),
    })
    .optional(),
});

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("*")
    .in("role", ["STAFF", "DRIVER", "ADMIN"])
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ staff: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const parsed = staffCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const targetRole = parsed.data.role ?? "STAFF";
  const effectivePerms =
    targetRole === "DRIVER"
      ? {
          can_scan: false,
          can_view_attendance: false,
          can_correct_attendance: false,
          can_view_reports: false,
          can_broadcast_bus: true,
        }
      : parsed.data.staff_permissions;

  const admin = createSupabaseAdminClient();
  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.full_name,
      role: targetRole,
    },
  });

  if (authErr || !created.user) {
    return NextResponse.json(
      { error: authErr?.message || "Failed to create account" },
      { status: 400 }
    );
  }

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: created.user.id,
      email: parsed.data.email,
      full_name: parsed.data.full_name,
      role: targetRole,
      staff_permissions: effectivePerms,
      is_active: true,
    })
    .select("*")
    .single();

  if (profErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  return NextResponse.json({ staff: profile }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const parsed = staffUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update({
      ...(parsed.data.is_active !== undefined ? { is_active: parsed.data.is_active } : {}),
      ...(parsed.data.staff_permissions
        ? { staff_permissions: parsed.data.staff_permissions }
        : {}),
    })
    .eq("id", parsed.data.id)
    .in("role", ["STAFF", "DRIVER"])
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ staff: data });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const queryId = request.nextUrl.searchParams.get("id");
  const body = queryId ? null : await request.json().catch(() => null);
  const targetId = queryId || (body && typeof body.id === "string" ? body.id : "");

  if (!uuidSchema.safeParse(targetId).success) {
    return NextResponse.json({ error: "Valid user ID is required" }, { status: 400 });
  }

  if (targetId === auth.profile.id) {
    return NextResponse.json(
      { error: "You cannot delete your own active administrator account." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id, role, email")
    .eq("id", targetId)
    .maybeSingle();

  if (!targetProfile) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  if (targetProfile.role === "ADMIN") {
    return NextResponse.json(
      { error: "Administrator accounts cannot be deleted from this screen." },
      { status: 403 }
    );
  }

  if (targetProfile.role !== "STAFF" && targetProfile.role !== "DRIVER") {
    return NextResponse.json(
      { error: "Only STAFF or DRIVER accounts can be removed here." },
      { status: 400 }
    );
  }

  const { error: delAuthErr } = await admin.auth.admin.deleteUser(targetId);
  if (delAuthErr && !/not found/i.test(delAuthErr.message)) {
    return NextResponse.json({ error: delAuthErr.message }, { status: 500 });
  }

  // Ensure profile row is removed even if auth user was previously orphaned
  await admin.from("profiles").delete().eq("id", targetId);

  return NextResponse.json({ deleted: true, id: targetId });
}
