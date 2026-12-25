import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { checkRateLimitAsync } from "@/lib/utils/rate-limit";

const bootstrapSchema = z.object({
  secret: z.string().min(6),
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8),
});

function timingSafeCompare(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * One-time initial Admin account bootstrapper.
 * Succeeds ONLY when 0 ADMIN profiles currently exist and BOOTSTRAP_ADMIN_SECRET matches.
 */
export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 503 }
    );
  }

  const expectedSecret = process.env.BOOTSTRAP_ADMIN_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "BOOTSTRAP_ADMIN_SECRET is not configured on the server." },
      { status: 403 }
    );
  }

  const rl = await checkRateLimitAsync("bootstrap-admin", 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bootstrapSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!timingSafeCompare(parsed.data.secret, expectedSecret)) {
    return NextResponse.json({ error: "Invalid bootstrap secret." }, { status: 403 });
  }

  const adminClient = createSupabaseAdminClient();
  const { count } = await adminClient
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "ADMIN");

  if ((count ?? 0) > 0) {
    return NextResponse.json(
      { error: "An administrator account already exists." },
      { status: 409 }
    );
  }

  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name, role: "ADMIN" },
  });

  if (createErr || !created.user) {
    return NextResponse.json(
      { error: createErr?.message || "Failed to create auth user" },
      { status: 400 }
    );
  }

  const { error: profileErr } = await adminClient.from("profiles").insert({
    id: created.user.id,
    email: parsed.data.email,
    full_name: parsed.data.full_name,
    role: "ADMIN",
    is_active: true,
  });

  if (profileErr) {
    await adminClient.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: profileErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: created.user.id, email: parsed.data.email });
}
