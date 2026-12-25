import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

// Load .env.local
const envPath = path.resolve(process.cwd(), ".env.local");
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const eq = t.indexOf("=");
  if (eq > 0 && !process.env[t.slice(0, eq)]) {
    process.env[t.slice(0, eq)] = t.slice(eq + 1);
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3099";

const adminDb = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function buildSupabaseAuthCookie(session) {
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  const cookieName = `sb-${ref}-auth-token`;
  const encoded = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  // @supabase/ssr chunks cookies > 3180 bytes
  if (encoded.length <= 3180) {
    return `${cookieName}=${encoded}`;
  }
  const chunks = [];
  for (let i = 0; i < encoded.length; i += 3180) {
    chunks.push(`${cookieName}.${chunks.length}=${encoded.slice(i, i + 3180)}`);
  }
  return chunks.join("; ");
}

async function run() {
  console.log("1. Checking live PostgreSQL tables, seed data, and storage bucket...");
  const [deptsRes, yearsRes, sessionsRes, settingsRes, bucketRes] = await Promise.all([
    adminDb.from("departments").select("id, code, name"),
    adminDb.from("academic_years").select("id, label, is_current"),
    adminDb.from("attendance_sessions").select("id, code, name, is_default"),
    adminDb.from("college_settings").select("college_name, timezone"),
    adminDb.storage.getBucket("student-photos"),
  ]);

  assert.ok(!deptsRes.error && deptsRes.data.length >= 1, "Departments seeded");
  assert.ok(!yearsRes.error && yearsRes.data.length >= 1, "Academic years seeded");
  assert.ok(!sessionsRes.error && sessionsRes.data.length >= 1, "Attendance sessions seeded");
  assert.ok(!settingsRes.error && settingsRes.data.length >= 1, "College settings seeded");
  assert.ok(!bucketRes.error && bucketRes.data?.id === "student-photos", "Storage bucket exists");
  console.log("   ✓ All tables, seed rows, and storage bucket verified.");

  console.log("2. Ensuring Admin account exists (admin@scet.edu)...");
  const adminEmail = "admin@scet.edu";
  const adminPass = "Admin@123456";
  const { data: existingAdmin } = await adminDb
    .from("profiles")
    .select("id")
    .eq("email", adminEmail)
    .maybeSingle();

  if (!existingAdmin) {
    const { data: u, error: uErr } = await adminDb.auth.admin.createUser({
      email: adminEmail,
      password: adminPass,
      email_confirm: true,
      user_metadata: { full_name: "College Administrator", role: "ADMIN" },
    });
    assert.ok(!uErr && u.user, `Admin auth creation: ${uErr?.message}`);
    const { error: pErr } = await adminDb.from("profiles").insert({
      id: u.user.id,
      email: adminEmail,
      full_name: "College Administrator",
      role: "ADMIN",
      is_active: true,
    });
    assert.ok(!pErr, `Admin profile insert: ${pErr?.message}`);
  }

  const adminAuthClient = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: adminSignIn, error: adminSignInErr } =
    await adminAuthClient.auth.signInWithPassword({
      email: adminEmail,
      password: adminPass,
    });
  assert.ok(!adminSignInErr && adminSignIn.session, "Admin login succeeds");
  const adminCookie = buildSupabaseAuthCookie(adminSignIn.session);
  console.log("   ✓ Admin login & session cookie ready.");

  console.log("3. Testing Admin Dashboard & Student Registration (Rahul Kumar)...");
  const adminDashRes = await fetch(`${BASE_URL}/admin/dashboard`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminDashRes.status, 200, "/admin/dashboard renders 200");

  const testStudentId = `STU_E2E_${Date.now()}`;
  const testRoll = `E2E${String(Date.now()).slice(-6)}`;
  const testEmail = `rahul.e2e.${Date.now()}@amritasai.org.in`;
  const testPass = "Rahul@123456";

  // Verify personal email (e.g. @gmail.com) is strictly rejected for student registration
  const personalEmailRes = await fetch(`${BASE_URL}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      full_name: "Personal Email Blocked",
      student_id: `PER_${Date.now()}`,
      roll_number: `PER${String(Date.now()).slice(-5)}`,
      email: `personal.${Date.now()}@gmail.com`,
      phone: "+91 9876543210",
      department_id: deptsRes.data[0].id,
      academic_year_id: yearsRes.data[0].id,
      year: 2,
      semester: 4,
      section: "A",
      admission_year: 2025,
      status: "ACTIVE",
      portal_password: testPass,
    }),
  });
  assert.equal(personalEmailRes.status, 400, "Personal email (@gmail.com) rejected for student registration");
  console.log("   ✓ Personal email (@gmail.com) rejected with 400.");

  const createRes = await fetch(`${BASE_URL}/api/students`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: adminCookie,
    },
    body: JSON.stringify({
      full_name: "Rahul Kumar",
      student_id: testStudentId,
      roll_number: testRoll,
      email: testEmail,
      phone: "+91 9876543210",
      department_id: deptsRes.data[0].id,
      academic_year_id: yearsRes.data[0].id,
      year: 2,
      semester: 4,
      section: "A",
      admission_year: 2025,
      status: "ACTIVE",
      portal_password: testPass,
    }),
  });
  const createJson = await createRes.json();
  assert.equal(createRes.status, 201, `Student registration 201: ${JSON.stringify(createJson)}`);
  assert.ok(createJson.barcode?.barcode_value?.startsWith("SCB-"), "Opaque Code 128 barcode auto-generated");
  const createdStudentUuid = createJson.student.id;
  const createdUserId = createJson.student.user_id;
  const barcodeVal = createJson.barcode.barcode_value;
  console.log(`   ✓ Rahul Kumar registered (${testStudentId}) with auto-barcode ${barcodeVal}.`);

  try {
    console.log("4. Verifying duplicate student rejection (409)...");
    const dupRes = await fetch(`${BASE_URL}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        full_name: "Rahul Duplicate",
        student_id: testStudentId,
        roll_number: testRoll,
        email: testEmail,
        phone: "+91 9876543210",
        department_id: deptsRes.data[0].id,
        academic_year_id: yearsRes.data[0].id,
        year: 2,
        semester: 4,
        section: "A",
        admission_year: 2025,
        status: "ACTIVE",
      }),
    });
    assert.equal(dupRes.status, 409, "Duplicate Student ID/Roll/Email rejected with 409");
    console.log("   ✓ Duplicate registration blocked.");

    console.log("5. Testing Student Login, Self-Only Access & Admin Route Protection...");
    const stuAuthClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: stuSignIn, error: stuErr } = await stuAuthClient.auth.signInWithPassword({
      email: testEmail,
      password: testPass,
    });
    assert.ok(!stuErr && stuSignIn.session, "Student login succeeds");
    const studentCookie = buildSupabaseAuthCookie(stuSignIn.session);

    const stuBlockedAdminApi = await fetch(`${BASE_URL}/api/students`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(stuBlockedAdminApi.status, 403, "Student blocked from /api/students (403)");

    const stuBlockedScanApi = await fetch(`${BASE_URL}/api/attendance/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({
        barcode_value: barcodeVal,
        session_id: sessionsRes.data[0].id,
      }),
    });
    assert.equal(stuBlockedScanApi.status, 403, "Student blocked from /api/attendance/scan (403)");

    const stuDashRes = await fetch(`${BASE_URL}/student/dashboard`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(stuDashRes.status, 200, "/student/dashboard loads 200");
    const stuRegPageRes = await fetch(`${BASE_URL}/student/attendance/register`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(stuRegPageRes.status, 200, "/student/attendance/register loads 200");

    const stuProfileEditRes = await fetch(`${BASE_URL}/api/student/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({
        full_name: "Rahul Kumar",
        department_id: deptsRes.data[0].id,
        year: 2,
        semester: 4,
        section: "B",
        phone: "+91 9998887776",
        date_of_birth: "2005-05-15",
        admission_year: 2025,
      }),
    });
    const stuProfileEditJson = await stuProfileEditRes.json();
    assert.equal(stuProfileEditRes.status, 200, "Student can edit own profile");
    assert.equal(stuProfileEditJson.student.phone, "+91 9998887776");
    assert.equal(stuProfileEditJson.student.section, "B");
    console.log("   ✓ Student portal & self-profile edit accessible; Admin routes & APIs strictly blocked.");

    console.log("6. Verifying Barcode Preview (Approve/Cancel step), then Approving & Checking Duplicate...");
    const defaultSession =
      sessionsRes.data.find((s) => s.is_default) ?? sessionsRes.data[0];

    // Step 6a: Verify preview does NOT write attendance yet
    const verifyRes = await fetch(`${BASE_URL}/api/attendance/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        barcode_value: barcodeVal,
        session_id: defaultSession.id,
        scan_source: "CAMERA",
      }),
    });
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.ok, true, `Verify preview succeeded: ${JSON.stringify(verifyJson)}`);
    assert.equal(verifyJson.code, "READY_TO_APPROVE");
    assert.equal(verifyJson.student.full_name, "Rahul Kumar");

    const preRegRes = await fetch(`${BASE_URL}/api/register`, {
      headers: { Cookie: studentCookie },
    });
    const preRegJson = await preRegRes.json();
    assert.equal(preRegJson.register.annualP, 0, "No attendance recorded before Admin clicks Approve");

    // Step 6b: Admin clicks Approve -> commits PRESENT
    const scan1Res = await fetch(`${BASE_URL}/api/attendance/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        barcode_value: barcodeVal,
        session_id: defaultSession.id,
        scan_source: "CAMERA",
      }),
    });
    const scan1Json = await scan1Res.json();
    assert.equal(scan1Json.ok, true, `1st scan succeeded: ${JSON.stringify(scan1Json)}`);
    assert.equal(scan1Json.code, "SUCCESS");
    assert.equal(scan1Json.student.full_name, "Rahul Kumar");
    assert.equal(scan1Json.attendance.status, "PRESENT");

    // Step 6c: Scanning again detects duplicate immediately on verify AND scan
    const verifyDupRes = await fetch(`${BASE_URL}/api/attendance/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        barcode_value: barcodeVal,
        session_id: defaultSession.id,
        scan_source: "CAMERA",
      }),
    });
    const verifyDupJson = await verifyDupRes.json();
    assert.equal(verifyDupJson.ok, false);
    assert.equal(verifyDupJson.code, "DUPLICATE");
    assert.equal(verifyDupJson.message, "ALREADY MARKED PRESENT");

    const scan2Res = await fetch(`${BASE_URL}/api/attendance/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        barcode_value: barcodeVal,
        session_id: defaultSession.id,
        scan_source: "CAMERA",
      }),
    });
    const scan2Json = await scan2Res.json();
    assert.equal(scan2Json.ok, false);
    assert.equal(scan2Json.code, "DUPLICATE");
    assert.equal(scan2Json.message, "ALREADY MARKED PRESENT");
    console.log("   ✓ Verify preview -> Approve -> PRESENT -> Duplicate detection all passed.");

    console.log("7. Verifying Student Digital Attendance Register reflects P & 100%...");
    const regApiRes = await fetch(`${BASE_URL}/api/register`, {
      headers: { Cookie: studentCookie },
    });
    const regApiJson = await regApiRes.json();
    assert.equal(regApiRes.status, 200);
    assert.equal(regApiJson.register.annualP, 1, "Register shows 1 Present day");
    assert.equal(regApiJson.register.annualA, 0, "Register shows 0 Absent days");
    assert.equal(regApiJson.register.annualPercentage, 100, "Register percentage is 100%");
    console.log("   ✓ Live Digital Attendance Register updated accurately.");

    console.log("8. Verifying invalid barcode handling, /api/health, /api/metrics, & pagination...");
    const badScanRes = await fetch(`${BASE_URL}/api/attendance/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        barcode_value: "SCB-INVALID999999",
        session_id: defaultSession.id,
        scan_source: "CAMERA",
      }),
    });
    const badScanJson = await badScanRes.json();
    assert.equal(badScanJson.ok, false);
    assert.equal(badScanJson.code, "NOT_FOUND");

    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const healthJson = await healthRes.json();
    assert.equal(healthRes.status, 200);
    assert.equal(healthJson.status, "healthy");
    assert.equal(healthJson.database.connected, true);

    const metricsRes = await fetch(`${BASE_URL}/api/metrics`, {
      headers: { Cookie: adminCookie },
    });
    const metricsJson = await metricsRes.json();
    assert.equal(metricsRes.status, 200);
    assert.ok(metricsJson.routes["api.attendance.scan"]?.p95Ms >= 0, "p95 latency tracked");

    const pagedRes = await fetch(`${BASE_URL}/api/students?page=1&limit=10`, {
      headers: { Cookie: adminCookie },
    });
    const pagedJson = await pagedRes.json();
    assert.equal(pagedRes.status, 200);
    assert.ok(pagedJson.pagination?.page === 1 && pagedJson.pagination?.limit === 10);
    console.log("   ✓ Invalid barcode, /api/health, /api/metrics (p95), and pagination verified.");
  } finally {
    console.log("9. Cleaning up temporary E2E test student record...");
    await adminDb.from("students").delete().eq("id", createdStudentUuid);
    if (createdUserId) {
      await adminDb.auth.admin.deleteUser(createdUserId);
    }
    console.log("   ✓ Cleanup complete.");
  }

  console.log("\nALL LIVE E2E ACCEPTANCE CHECKS PASSED!");
}

run().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
