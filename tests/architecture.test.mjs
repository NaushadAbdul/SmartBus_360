import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Verify SQL migrations contain required tables, constraints, and RLS enablement
test("PostgreSQL migrations define all required tables, constraints, and RLS", () => {
  const mig1 = fs.readFileSync(
    path.resolve("supabase/migrations/001_initial_schema.sql"),
    "utf8"
  );
  const mig2 = fs.readFileSync(
    path.resolve("supabase/migrations/002_rls_policies.sql"),
    "utf8"
  );

  const requiredTables = [
    "profiles",
    "students",
    "departments",
    "barcodes",
    "attendance",
    "attendance_sessions",
    "academic_years",
    "academic_calendar",
    "scan_logs",
    "attendance_audit_logs",
  ];

  for (const tbl of requiredTables) {
    assert.ok(
      mig1.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`),
      `Missing table ${tbl} in 001_initial_schema.sql`
    );
    assert.ok(
      mig2.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`),
      `Missing RLS on ${tbl} in 002_rls_policies.sql`
    );
  }

  assert.ok(
    mig1.includes("UNIQUE (student_id, attendance_date, session_id)"),
    "Missing UNIQUE(student_id, attendance_date, session_id) constraint"
  );
  assert.ok(
    mig1.includes("CREATE OR REPLACE FUNCTION public.record_barcode_attendance"),
    "Missing transactional record_barcode_attendance RPC"
  );
});

// Verify server-only credentials are never imported in client components
test("SUPABASE_SERVICE_ROLE_KEY is isolated to server-only modules", () => {
  const srcDir = path.resolve("src");
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  }
  walk(srcDir);

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const isClient = content.startsWith('"use client"') || content.startsWith("'use client'");
    if (isClient) {
      assert.ok(
        !content.includes("SUPABASE_SERVICE_ROLE_KEY"),
        `Client file ${file} references SUPABASE_SERVICE_ROLE_KEY`
      );
      assert.ok(
        !content.includes("@/lib/supabase/admin"),
        `Client file ${file} imports server-only admin client`
      );
    }
  }
});
