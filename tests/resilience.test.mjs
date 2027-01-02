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
  const adminDashSrc = fs.readFileSync(
    path.resolve("src/components/admin/AdminDashboardClient.tsx"),
    "utf8"
  );
  assert.ok(
    adminDashSrc.includes("AdminDashboardBusesCard"),
    "Admin dashboard must include the live bus tracker panel"
  );
  assert.ok(fs.existsSync(path.resolve("src/components/bus/AdminDashboardBusesCard.tsx")));
  assert.ok(fs.existsSync(path.resolve("src/app/staff/live-buses/page.tsx")));
  const staffDashSrc = fs.readFileSync(
    path.resolve("src/app/staff/dashboard/page.tsx"),
    "utf8"
  );
  assert.ok(
    staffDashSrc.includes("AdminDashboardBusesCard"),
    "Staff dashboard must include live bus tracking of all buses"
  );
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
  assert.ok(
    busesDataSrc.includes("trip_started_at"),
    "getBusFleet must scope live passenger counts to the current active trip_started_at"
  );
});

test("Migration 007, instant trip reset, barcode schedule, and Morning/Evening registers are wired", () => {
  const mig7 = fs.readFileSync(
    path.resolve("supabase/migrations/007_trip_reset_and_barcode_schedule.sql"),
    "utf8"
  );
  for (const token of [
    "trip_started_at",
    "bus_boarded_at",
    "barcode_schedule_enabled",
    "morning_start_time",
    "evening_start_time",
    "'MORNING'",
    "'EVENING'",
  ]) {
    assert.ok(mig7.includes(token), `Migration 007 missing token: ${token}`);
  }

  const locationApiSrc = fs.readFileSync(
    path.resolve("src/app/api/buses/location/route.ts"),
    "utf8"
  );
  assert.ok(
    locationApiSrc.includes('from("bus_live_locations").delete()'),
    "END_TRIP must delete bus_live_locations immediately"
  );
  assert.ok(
    locationApiSrc.includes("trip_started_at: null"),
    "END_TRIP must reset trip_started_at to null for 0/50 count reset"
  );

  const verifySrc = fs.readFileSync(
    path.resolve("src/app/api/attendance/verify/route.ts"),
    "utf8"
  );
  const scanSrc = fs.readFileSync(
    path.resolve("src/app/api/attendance/scan/route.ts"),
    "utf8"
  );
  assert.ok(verifySrc.includes("evaluateBarcodeWindowStatus"));
  assert.ok(scanSrc.includes("evaluateBarcodeWindowStatus"));
  assert.ok(scanSrc.includes("BARCODE_INACTIVE"));

  const registerSrc = fs.readFileSync(
    path.resolve("src/components/register/CollegeAttendanceRegister.tsx"),
    "utf8"
  );
  assert.ok(registerSrc.includes("Morning Attendance Register"));
  assert.ok(registerSrc.includes("Evening Attendance Register"));
  assert.ok(registerSrc.includes("MORNING ATTENDANCE REGISTER"));
  assert.ok(registerSrc.includes("EVENING ATTENDANCE REGISTER"));
});

test("Transport Excel roster, Migration 008, and strict transport-only student auth are wired", () => {
  const rosterJson = JSON.parse(
    fs.readFileSync(path.resolve("src/data/transport-roster.json"), "utf8")
  );
  assert.equal(rosterJson.length, 1228);
  assert.ok(
    rosterJson.some((r) => r.normReg === "24AJ1A0450" && r.busNumber === 3),
    "Roster must include Excel student 24AJ1A0450 on Bus 3"
  );
  assert.ok(
    rosterJson.some((r) => r.normReg === "24AJ1A4231" && r.busNumber === 21),
    "Roster must include Excel student 24AJ1A4231 on Bus 21"
  );
  assert.ok(
    !rosterJson.some((r) => r.normReg === "99ZZ9X9999"),
    "Roster must exclude unenrolled arbitrary student IDs"
  );

  const mig8 = fs.readFileSync(
    path.resolve("supabase/migrations/008_transport_roster.sql"),
    "utf8"
  );
  assert.ok(mig8.includes("CREATE TABLE IF NOT EXISTS public.transport_roster"));
  assert.ok(mig8.includes("ENABLE ROW LEVEL SECURITY"));
  assert.ok(mig8.includes("'24AJ1A0450'"));

  const onboardingSrc = fs.readFileSync(
    path.resolve("src/lib/auth/student-onboarding.ts"),
    "utf8"
  );
  const sessionSrc = fs.readFileSync(
    path.resolve("src/lib/auth/session.ts"),
    "utf8"
  );
  assert.ok(onboardingSrc.includes("findEnrolledTransportStudent"));
  assert.ok(onboardingSrc.includes("not-in-transport-roster"));
  assert.ok(sessionSrc.includes("findEnrolledTransportStudent"));
});

test("TransportHelpWidget integrates WhatsApp and Call popup for +91 94907 97533", () => {
  const widgetSrc = fs.readFileSync(
    path.resolve("src/components/support/TransportHelpWidget.tsx"),
    "utf8"
  );
  assert.ok(widgetSrc.includes("https://wa.me/919490797533"));
  assert.ok(widgetSrc.includes("tel:+919490797533"));
  assert.ok(widgetSrc.includes("+91 94907 97533"));
  const studentLayoutSrc = fs.readFileSync(
    path.resolve("src/app/student/layout.tsx"),
    "utf8"
  );
  assert.ok(studentLayoutSrc.includes("TransportHelpWidget"));
  const studentBusesCardSrc = fs.readFileSync(
    path.resolve("src/components/bus/StudentDashboardBusesCard.tsx"),
    "utf8"
  );
  assert.ok(
    studentBusesCardSrc.includes('buses.filter((b) => b.trip_status === "ON_ROUTE")'),
    "Student dashboard bus card must only show ON_ROUTE live buses and hide stopped buses"
  );
});

test("Individual bus attendance sheet API and Admin/Staff pages are wired", () => {
  const apiSrc = fs.readFileSync(
    path.resolve("src/app/api/bus-attendance/route.ts"),
    "utf8"
  );
  assert.ok(apiSrc.includes('requireApiRole(["ADMIN", "STAFF"])'));
  assert.ok(fs.existsSync(path.resolve("src/app/admin/bus-attendance/page.tsx")));
  assert.ok(fs.existsSync(path.resolve("src/app/staff/bus-attendance/page.tsx")));
  assert.ok(
    fs.existsSync(path.resolve("src/components/attendance/BusAttendanceSheetClient.tsx"))
  );
});

test("Single-device student login lock and local-scoped auto-logout are enforced", () => {
  const mig9 = fs.readFileSync(
    path.resolve("supabase/migrations/009_single_device_lock.sql"),
    "utf8"
  );
  assert.ok(mig9.includes("active_device_token"));
  assert.ok(mig9.includes("active_device_updated_at"));

  const deviceLib = fs.readFileSync(
    path.resolve("src/lib/auth/device-session.ts"),
    "utf8"
  );
  assert.ok(deviceLib.includes("claimOrValidateStudentDeviceSession"));
  assert.ok(deviceLib.includes("releaseStudentDeviceSession"));
  assert.ok(deviceLib.includes("multi-device-restricted"));

  const guardSrc = fs.readFileSync(
    path.resolve("src/components/auth/StudentSessionGuard.tsx"),
    "utf8"
  );
  assert.ok(guardSrc.includes('/api/auth/device-session'));
  assert.ok(guardSrc.includes('signOut({ scope: "local" })'));
  assert.ok(guardSrc.includes("multi-device-restricted"));

  const studentLayoutSrc = fs.readFileSync(
    path.resolve("src/app/student/layout.tsx"),
    "utf8"
  );
  assert.ok(studentLayoutSrc.includes("StudentSessionGuard"));

  const callbackSrc = fs.readFileSync(
    path.resolve("src/app/auth/callback/route.ts"),
    "utf8"
  );
  const ensureSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/ensure-student-profile/route.ts"),
    "utf8"
  );
  const loginSrc = fs.readFileSync(
    path.resolve("src/app/login/page.tsx"),
    "utf8"
  );
  const shellSrc = fs.readFileSync(
    path.resolve("src/components/layout/DashboardShell.tsx"),
    "utf8"
  );
  assert.ok(callbackSrc.includes('signOut({ scope: "local" })'));
  assert.ok(ensureSrc.includes('signOut({ scope: "local" })'));
  assert.ok(loginSrc.includes('signOut({ scope: "local" })'));
  assert.ok(shellSrc.includes('signOut({ scope: "local" })'));

  const studentApiSrc = fs.readFileSync(
    path.resolve("src/app/api/students/[id]/route.ts"),
    "utf8"
  );
  assert.ok(studentApiSrc.includes("export async function POST"));
  assert.ok(studentApiSrc.includes("active_device_token: null"));
});

test("Bus route lists match official Excel transport routes across Driver, Student, and DB migrations", () => {
  const geoSrc = fs.readFileSync(path.resolve("src/lib/utils/geo.ts"), "utf8");
  assert.ok(geoSrc.includes("Bus 3 — KESARAPALLI"));
  assert.ok(geoSrc.includes("Bus 14 — Sivapuram"));
  assert.ok(geoSrc.includes("Bus 21 — SWATHI CENTER"));
  assert.ok(geoSrc.includes("Bus 33 — PANJACENTER"));
  assert.ok(geoSrc.includes("getBusRouteForCode"));
  assert.ok(geoSrc.includes("16.6414364"));
  assert.ok(geoSrc.includes("80.4012812"));
  assert.ok(geoSrc.includes("https://maps.app.goo.gl/8AtebPnSWBiopRYd6"));
  assert.ok(geoSrc.includes("getBusOriginForCode"));
  assert.ok(geoSrc.includes("buildCollegeDirectionsUrl"));

  const mig10 = fs.readFileSync(
    path.resolve("supabase/migrations/010_update_real_bus_routes.sql"),
    "utf8"
  );
  assert.ok(mig10.includes("Bus 3 — KESARAPALLI"));
  assert.ok(mig10.includes("Bus 29 — ROUTE: THAKKELAPADU"));
  assert.ok(mig10.includes("Bus 33 — PANJACENTER"));
  assert.ok(mig10.includes("ON CONFLICT (bus_number) DO UPDATE"));

  const busesSrc = fs.readFileSync(path.resolve("src/lib/data/buses.ts"), "utf8");
  assert.ok(busesSrc.includes("getBusRouteForCode"));
});

test("Admin barcodes are enriched and organized into individual bus files", () => {
  const barcodeDataSrc = fs.readFileSync(
    path.resolve("src/lib/data/barcodes.ts"),
    "utf8"
  );
  assert.ok(barcodeDataSrc.includes("enrichBarcodesWithBusInfo"));
  assert.ok(barcodeDataSrc.includes("getAllStaticTransportRoster"));

  const barcodePageSrc = fs.readFileSync(
    path.resolve("src/app/admin/barcodes/page.tsx"),
    "utf8"
  );
  assert.ok(barcodePageSrc.includes("enrichBarcodesWithBusInfo"));

  const barcodeClientSrc = fs.readFileSync(
    path.resolve("src/components/admin/BarcodeManagementClient.tsx"),
    "utf8"
  );
  assert.ok(barcodeClientSrc.includes("ROSTER_BUS_ROUTES"));
  assert.ok(barcodeClientSrc.includes("downloadBusHtmlBarcodeSheet"));
  assert.ok(barcodeClientSrc.includes("downloadBusCsvFile"));
  assert.ok(barcodeClientSrc.includes("Individual Bus Files"));
});

test("Admin Dashboard shows Bus-wise Attendance and Admin panel removes barcode scanner", () => {
  const adminLayoutSrc = fs.readFileSync(
    path.resolve("src/app/admin/layout.tsx"),
    "utf8"
  );
  assert.ok(!adminLayoutSrc.includes("/admin/scan-attendance"));
  assert.ok(!adminLayoutSrc.includes("Scan Attendance"));

  const adminScanPageSrc = fs.readFileSync(
    path.resolve("src/app/admin/scan-attendance/page.tsx"),
    "utf8"
  );
  assert.ok(adminScanPageSrc.includes('redirect("/admin/bus-attendance")'));
  assert.ok(!adminScanPageSrc.includes("MobileBarcodeScanner"));

  const adminDashDataSrc = fs.readFileSync(
    path.resolve("src/lib/data/admin-dashboard.ts"),
    "utf8"
  );
  assert.ok(adminDashDataSrc.includes("BusAttendanceMetric"));
  assert.ok(adminDashDataSrc.includes("loadRosterEntries"));

  const adminDashClientSrc = fs.readFileSync(
    path.resolve("src/components/admin/AdminDashboardClient.tsx"),
    "utf8"
  );
  assert.ok(adminDashClientSrc.includes("Bus-wise Attendance"));
  assert.ok(!adminDashClientSrc.includes("Department-wise Attendance"));
  assert.ok(!adminDashClientSrc.includes("/admin/scan-attendance"));
});

test("OpenStreetMap LeafletBusMap, offline store-and-forward GPS, and dead-zone UI are wired", () => {
  assert.ok(!fs.existsSync(path.resolve("src/components/bus/GoogleBusMap.tsx")));
  assert.ok(fs.existsSync(path.resolve("src/components/bus/LeafletBusMap.tsx")));
  const leafletSrc = fs.readFileSync(
    path.resolve("src/components/bus/LeafletBusMap.tsx"),
    "utf8"
  );
  assert.ok(leafletSrc.includes("tile.openstreetmap.org"));
  assert.ok(leafletSrc.includes("getBusSignalHealth"));
  assert.ok(leafletSrc.includes("recent_trail"));

  const queueSrc = fs.readFileSync(
    path.resolve("src/lib/bus/offline-gps-queue.ts"),
    "utf8"
  );
  assert.ok(queueSrc.includes("indexedDB"));
  assert.ok(queueSrc.includes("enqueueOfflineGpsPoint"));

  const locApiSrc = fs.readFileSync(
    path.resolve("src/app/api/buses/location/route.ts"),
    "utf8"
  );
  assert.ok(locApiSrc.includes("BATCH_PING"));

  const driverSrc = fs.readFileSync(
    path.resolve("src/components/bus/DriverGpsBroadcasterClient.tsx"),
    "utf8"
  );
  assert.ok(driverSrc.includes("flushOfflineQueue"));
  assert.ok(driverSrc.includes('addEventListener("online"'));

  const geoSrc = fs.readFileSync(
    path.resolve("src/lib/utils/geo.ts"),
    "utf8"
  );
  assert.ok(geoSrc.includes("Passing Dead Zone"));

  const studentTrackerSrc = fs.readFileSync(
    path.resolve("src/components/bus/StudentBusTrackerClient.tsx"),
    "utf8"
  );
  assert.ok(studentTrackerSrc.includes("getBusSignalHealth"));
});

test("Transport roster loaders paginate beyond Supabase 1000-row cap", () => {
  const busAttSrc = fs.readFileSync(
    path.resolve("src/lib/data/bus-attendance.ts"),
    "utf8"
  );
  const barcodesSrc = fs.readFileSync(
    path.resolve("src/lib/data/barcodes.ts"),
    "utf8"
  );
  assert.ok(busAttSrc.includes(".range(from, from + PAGE_SIZE - 1)"));
  assert.ok(barcodesSrc.includes(".range(from, from + PAGE_SIZE - 1)"));
});

test("PageTransition does not key or wrap App Router children in framer-motion", () => {
  const pageTransitionSrc = fs.readFileSync(
    path.resolve("src/components/layout/PageTransition.tsx"),
    "utf8"
  );
  assert.ok(!pageTransitionSrc.includes("framer-motion"));
  assert.ok(!pageTransitionSrc.includes("key={pathname}"));
  assert.ok(pageTransitionSrc.includes("page-enter"));
});

test("Add Student supports assigning bus number and syncs to transport_roster", () => {
  const schemaSrc = fs.readFileSync(
    path.resolve("src/lib/validators/schemas.ts"),
    "utf8"
  );
  assert.ok(schemaSrc.includes("bus_number:"));
  assert.ok(schemaSrc.includes("bus_stop:"));

  const formSrc = fs.readFileSync(
    path.resolve("src/components/admin/StudentRegistrationForm.tsx"),
    "utf8"
  );
  assert.ok(formSrc.includes("ROSTER_BUS_ROUTES"));
  assert.ok(formSrc.includes("College Bus Number"));

  const apiSrc = fs.readFileSync(
    path.resolve("src/app/api/students/route.ts"),
    "utf8"
  );
  assert.ok(apiSrc.includes('from("transport_roster")'));
  assert.ok(apiSrc.includes("bus_number: busNumber"));
});

test("Time-slot P/A auto-absent evaluation is wired for Bus Sheet, Register, and Student Dashboard", () => {
  const schedSrc = fs.readFileSync(
    path.resolve("src/lib/utils/barcode-schedule.ts"),
    "utf8"
  );
  assert.ok(schedSrc.includes("evaluateSessionSlotClosedState"));

  const busAttSrc = fs.readFileSync(
    path.resolve("src/lib/data/bus-attendance.ts"),
    "utf8"
  );
  assert.ok(busAttSrc.includes("evaluateSessionSlotClosedState"));
  assert.ok(busAttSrc.includes("autoMarkMorningAbsent"));

  const regEngineSrc = fs.readFileSync(
    path.resolve("src/lib/attendance/register-engine.ts"),
    "utf8"
  );
  assert.ok(regEngineSrc.includes("activeScanDates"));
  assert.ok(regEngineSrc.includes("todaySlotClosed"));

  const studentPortalSrc = fs.readFileSync(
    path.resolve("src/lib/data/student-portal.ts"),
    "utf8"
  );
  assert.ok(studentPortalSrc.includes("loadCampusScanDatesAndTodaySlot"));
  assert.ok(studentPortalSrc.includes("todayMorningStatus"));

  const studentDashSrc = fs.readFileSync(
    path.resolve("src/app/student/dashboard/page.tsx"),
    "utf8"
  );
  assert.ok(studentDashSrc.includes("todayMorningStatus"));
  assert.ok(studentDashSrc.includes("todayEveningStatus"));

  const adminLayoutSrc = fs.readFileSync(
    path.resolve("src/app/admin/layout.tsx"),
    "utf8"
  );
  assert.ok(!adminLayoutSrc.includes("/admin/attendance/register"));
  assert.ok(!adminLayoutSrc.includes("Attendance Register"));

  const studentLayoutSrc = fs.readFileSync(
    path.resolve("src/app/student/layout.tsx"),
    "utf8"
  );
  assert.ok(!studentLayoutSrc.includes("/student/attendance/register"));
  assert.ok(!studentLayoutSrc.includes("/student/reports"));
  assert.ok(!studentLayoutSrc.includes("Attendance Register"));
});
