import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

// Load .env.local if present
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const [, , email, password, fullName = "College Administrator"] = process.argv;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

if (!email || !password || password.length < 8) {
  console.error("Usage: node scripts/bootstrap-admin.mjs <admin-email> <password(min 8)> [Full Name]");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: userRes, error: createErr } = await admin.auth.admin.createUser({
  email: email.toLowerCase(),
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName, role: "ADMIN" },
});

if (createErr || !userRes.user) {
  console.error("Failed to create admin user:", createErr?.message);
  process.exit(1);
}

const { error: profErr } = await admin.from("profiles").insert({
  id: userRes.user.id,
  email: email.toLowerCase(),
  full_name: fullName,
  role: "ADMIN",
  is_active: true,
});

if (profErr) {
  await admin.auth.admin.deleteUser(userRes.user.id);
  console.error("Failed to insert admin profile:", profErr.message);
  process.exit(1);
}

console.log(`Admin account provisioned successfully: ${email.toLowerCase()} (${userRes.user.id})`);
