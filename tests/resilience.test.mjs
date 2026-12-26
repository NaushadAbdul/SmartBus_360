import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Production readiness modules exist and export required primitives", () => {
  const expectedFiles = [
    "src/lib/cache/redis.ts",
    "src/lib/resilience/circuit-breaker.ts",
    "src/lib/resilience/idempotency.ts",
    "src/lib/resilience/job-queue.ts",
    "src/lib/observability/logger.ts",
    "src/lib/observability/telemetry.ts",
    "src/hooks/useDebouncedValue.ts",
    "src/lib/utils/image-webp.ts",
    "src/app/api/health/route.ts",
    "src/app/api/metrics/route.ts",
    "src/components/ui/PortalSkeleton.tsx",
    "src/components/layout/PageTransition.tsx",
  ];

  for (const rel of expectedFiles) {
    assert.ok(fs.existsSync(path.resolve(rel)), `Missing module: ${rel}`);
  }
});

test("Photo upload endpoint enforces WebP conversion via sharp", () => {
  const uploadSrc = fs.readFileSync(
    path.resolve("src/app/api/upload/photo/route.ts"),
    "utf8"
  );
  assert.ok(uploadSrc.includes("sharp("), "Expected sharp usage in upload route");
  assert.ok(uploadSrc.includes(".webp("), "Expected .webp() conversion in upload route");
  assert.ok(
    uploadSrc.includes('contentType: "image/webp"'),
    "Expected image/webp content type"
  );
});

test("Students, Barcodes, and Attendance APIs support pagination", () => {
  for (const route of [
    "src/app/api/students/route.ts",
    "src/app/api/barcodes/route.ts",
    "src/app/api/attendance/route.ts",
  ]) {
    const content = fs.readFileSync(path.resolve(route), "utf8");
    assert.ok(content.includes("pagination"), `${route} missing pagination metadata`);
    assert.ok(content.includes(".range("), `${route} missing .range() pagination`);
  }
});

test("Auth callback and onboarding auto-provision @amritasai.org.in students", () => {
  const onboardingSrc = fs.readFileSync(
    path.resolve("src/lib/auth/student-onboarding.ts"),
    "utf8"
  );
  const callbackSrc = fs.readFileSync(
    path.resolve("src/app/auth/callback/route.ts"),
    "utf8"
  );
  assert.ok(
    onboardingSrc.includes("isInstitutionalStudentEmail"),
    "Must enforce @amritasai.org.in check before provisioning"
  );
  assert.ok(
    onboardingSrc.includes('from("barcodes").insert'),
    "Must automatically generate a Code 128 barcode for new students"
  );
  assert.ok(
    callbackSrc.includes("ensureStudentOnboarding"),
    "Callback route must invoke shared auto-onboarding"
  );
});

test("Bus GPS tracking migration, APIs, and pages are wired with RLS and auth", () => {
  const mig4 = fs.readFileSync(
    path.resolve("supabase/migrations/004_bus_tracking.sql"),
    "utf8"
  );
  for (const tbl of [
    "buses",
    "bus_stops",
    "bus_live_locations",
    "bus_location_history",
  ]) {
    assert.ok(mig4.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`));
    assert.ok(mig4.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`));
  }
  const telemetrySrc = fs.readFileSync(
    path.resolve("src/app/api/buses/telemetry/route.ts"),
    "utf8"
  );
  assert.ok(telemetrySrc.includes("timingSafeEqual"));
  assert.ok(fs.existsSync(path.resolve("src/app/student/bus-tracker/page.tsx")));
  assert.ok(fs.existsSync(path.resolve("src/app/staff/bus-tracker/page.tsx")));
  assert.ok(fs.existsSync(path.resolve("src/app/driver/bus-tracker/page.tsx")));
  assert.ok(fs.existsSync(path.resolve("src/app/driver-login/page.tsx")));
  const proxySrc = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
  assert.ok(
    proxySrc.includes('pathname.startsWith("/driver/")'),
    "proxy.ts must guard /driver/ without matching /driver-login"
  );
  assert.ok(fs.existsSync(path.resolve("supabase/migrations/006_driver_role.sql")));
  assert.ok(fs.existsSync(path.resolve("src/app/admin/buses/page.tsx")));
  const nextCfg = fs.readFileSync(path.resolve("next.config.ts"), "utf8");
  assert.ok(
    nextCfg.includes("geolocation=(self)"),
    "next.config.ts Permissions-Policy must allow geolocation=(self)"
  );
  assert.ok(
    nextCfg.includes("camera=(self)"),
    "next.config.ts Permissions-Policy must allow camera=(self)"
  );
  const busesDataSrc = fs.readFileSync(path.resolve("src/lib/data/buses.ts"), "utf8");
  assert.ok(
    busesDataSrc.includes("getISTMidnightUtcIso"),
    "getBusFleet must reset previous-day live bus states at IST midnight"
  );
});
