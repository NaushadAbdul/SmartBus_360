import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { generateOpaqueBarcodeValue } from "@/lib/utils/barcode";
import { isInstitutionalStudentEmail } from "@/lib/validators/schemas";
import { findEnrolledTransportStudent } from "@/lib/auth/transport-roster";
import { claimOrValidateStudentDeviceSession } from "@/lib/auth/device-session";
import { cacheInvalidatePrefix } from "@/lib/cache/redis";

const ROLL_BRANCH_CODE_MAP: Record<string, string[]> = {
  "05": ["CSE"],
  "20": ["CSE"],
  "42": ["CSM"],
  "61": ["CSM"],
  "66": ["CSM"],
  "44": ["CSD"],
  "54": ["CSD", "AIDS"],
  "45": ["AIDS", "CSD", "CSM"],
  "46": ["CBA"],
  "18": ["CBA", "CSE"],
  "58": ["CBA", "CSE"],
  "47": ["CIC"],
  "69": ["CIC"],
  "04": ["ECE"],
  "02": ["EEE"],
  "03": ["MECH"],
  "01": ["MECH"],
};

const DIPLOMA_BRANCH_CODE_MAP: Record<string, string[]> = {
  EC: ["ECE"],
  CM: ["CSM", "CSE"],
  EE: ["EEE"],
  M: ["MECH"],
  ME: ["MECH"],
  AM: ["CSM", "CBA"],
};

function getIstYearAndMonth(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value ?? new Date().getFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? new Date().getMonth() + 1);
  return { year, month };
}

function titleCaseFromEmailLocal(localPart: string): string {
  const cleaned = localPart.replace(/[._-]+/g, " ").trim();
  if (!cleaned) return "Student";
  // Preserve alphanumeric roll identifiers like 24aj1a4231 in uppercase
  if (/^\d{2}[a-z]{2}\d/i.test(localPart)) {
    return localPart.toUpperCase();
  }
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
    .slice(0, 120);
}

export function deriveStudentDefaultsFromEmail(
  normalizedEmail: string,
  userMetadata?: Record<string, unknown>
) {
  const localPart = normalizedEmail.split("@")[0] || "student";
  const sanitizedCode = localPart.toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const baseIdentifier =
    sanitizedCode.length >= 3 ? sanitizedCode.slice(0, 32) : `STU_${sanitizedCode || "USER"}`;

  const metaName =
    (typeof userMetadata?.full_name === "string" && userMetadata.full_name.trim()) ||
    (typeof userMetadata?.name === "string" && userMetadata.name.trim()) ||
    "";
  const fullName = (metaName || titleCaseFromEmailLocal(localPart)).slice(0, 120);

  const metaAvatar =
    (typeof userMetadata?.avatar_url === "string" && userMetadata.avatar_url.startsWith("https://")
      ? userMetadata.avatar_url
      : null) ||
    (typeof userMetadata?.picture === "string" && userMetadata.picture.startsWith("https://")
      ? userMetadata.picture
      : null);

  const { year: istYear, month: istMonth } = getIstYearAndMonth();

  // Standard college roll format e.g. 24aj1a4231 or diploma 24613-ec-033
  const rollMatch = /^(\d{2})[a-z]{2}\d[a-z](\d{2})?/i.exec(localPart);
  const diplomaMatch = /^(\d{2})613[-_]?([a-z]{1,2})/i.exec(localPart);
  let admissionYear = istYear;
  let studyYear = 1;
  let semester = 1;
  let candidateBranchCodes: string[] = [];

  if (rollMatch) {
    const yy = Number(rollMatch[1]);
    if (yy >= 15 && yy <= 50) {
      admissionYear = 2000 + yy;
      const offset = istMonth >= 6 ? 1 : 0;
      studyYear = Math.min(4, Math.max(1, istYear - admissionYear + offset));
      semester = Math.min(8, Math.max(1, istMonth >= 6 ? studyYear * 2 - 1 : studyYear * 2));
    }
    const branchDigits = rollMatch[2];
    if (branchDigits && ROLL_BRANCH_CODE_MAP[branchDigits]) {
      candidateBranchCodes = ROLL_BRANCH_CODE_MAP[branchDigits];
    }
  } else if (diplomaMatch) {
    const yy = Number(diplomaMatch[1]);
    if (yy >= 15 && yy <= 50) {
      admissionYear = 2000 + yy;
      const offset = istMonth >= 6 ? 1 : 0;
      studyYear = Math.min(3, Math.max(1, istYear - admissionYear + offset));
      semester = Math.min(6, Math.max(1, istMonth >= 6 ? studyYear * 2 - 1 : studyYear * 2));
    }
    const dipCode = diplomaMatch[2]?.toUpperCase();
    if (dipCode && DIPLOMA_BRANCH_CODE_MAP[dipCode]) {
      candidateBranchCodes = DIPLOMA_BRANCH_CODE_MAP[dipCode];
    }
  }

  return {
    baseIdentifier,
    fullName,
    avatarUrl: metaAvatar,
    admissionYear,
    studyYear,
    semester,
    candidateBranchCodes,
  };
}

export type StudentOnboardingResult =
  | {
      ok: true;
      role: "ADMIN" | "STAFF" | "STUDENT" | "DRIVER";
      created?: boolean;
      deviceToken?: string;
    }
  | {
      ok: false;
      errorCode:
        | "personal-account-blocked"
        | "unverified-email"
        | "not-in-transport-roster"
        | "multi-device-restricted"
        | "account-disabled"
        | "oauth-failed";
    };

export async function ensureStudentOnboarding(
  admin: SupabaseClient,
  user: User,
  incomingDeviceToken?: string | null
): Promise<StudentOnboardingResult> {
  if (!user.email) {
    return { ok: false, errorCode: "oauth-failed" };
  }

  const normalizedEmail = user.email.trim().toLowerCase();

  // 1. Check existing profile first (allows ADMIN / STAFF accounts of any domain)
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existingProfile) {
    if (!existingProfile.is_active) {
      return { ok: false, errorCode: "account-disabled" };
    }
    if (
      existingProfile.role === "ADMIN" ||
      existingProfile.role === "STAFF" ||
      existingProfile.role === "DRIVER"
    ) {
      return { ok: true, role: existingProfile.role };
    }
  }

  // 2. Enforce institutional domain & verified email for all STUDENT logins
  if (!isInstitutionalStudentEmail(normalizedEmail)) {
    if (!existingProfile) {
      await admin.auth.admin.deleteUser(user.id).catch(() => null);
    }
    return { ok: false, errorCode: "personal-account-blocked" };
  }

  if (!user.email_confirmed_at) {
    return { ok: false, errorCode: "unverified-email" };
  }

  // 2.5 Strictly enforce Excel Transport Management enrollment ("Excel students only")
  const transportCheck = await findEnrolledTransportStudent(admin, normalizedEmail);
  if (!transportCheck.enrolled) {
    if (!existingProfile) {
      await admin.auth.admin.deleteUser(user.id).catch(() => null);
    }
    return {
      ok: false,
      errorCode:
        transportCheck.reason === "transport-disabled"
          ? "account-disabled"
          : "not-in-transport-roster",
    };
  }
  const rosterEntry = transportCheck.entry;

  // 3. Check if a student record already exists by user_id or institutional email
  const { data: existingStudentByUid } = await admin
    .from("students")
    .select("id, user_id, full_name, status")
    .eq("user_id", user.id)
    .maybeSingle();

  const existingStudent =
    existingStudentByUid ??
    (
      await admin
        .from("students")
        .select("id, user_id, full_name, status")
        .eq("email", normalizedEmail)
        .maybeSingle()
    ).data;

  if (existingStudent) {
    if (existingStudent.status !== "ACTIVE") {
      return { ok: false, errorCode: "account-disabled" };
    }

    const resolvedName =
      existingStudent.full_name &&
      existingStudent.full_name.toUpperCase() !== rosterEntry.normReg
        ? existingStudent.full_name
        : rosterEntry.fullName;

    if (!existingProfile) {
      const { error: profErr } = await admin.from("profiles").insert({
        id: user.id,
        email: normalizedEmail,
        full_name: resolvedName,
        role: "STUDENT",
        is_active: true,
      });
      if (profErr) {
        return { ok: false, errorCode: "oauth-failed" };
      }
    }

    const studentPatch: Record<string, unknown> = {};
    if (existingStudent.user_id !== user.id) studentPatch.user_id = user.id;
    if (resolvedName !== existingStudent.full_name) studentPatch.full_name = resolvedName;
    if (rosterEntry.busNumber !== null) {
      studentPatch.bus_number = rosterEntry.busNumber;
      studentPatch.bus_route = rosterEntry.routeName;
      studentPatch.bus_stop = rosterEntry.stopName;
    }
    if (Object.keys(studentPatch).length > 0) {
      const updRes = await admin
        .from("students")
        .update(studentPatch)
        .eq("id", existingStudent.id);
      if (
        updRes.error &&
        /column .* does not exist/i.test(updRes.error.message || "")
      ) {
        const legacyPatch: Record<string, unknown> = {};
        if (existingStudent.user_id !== user.id) legacyPatch.user_id = user.id;
        if (resolvedName !== existingStudent.full_name) legacyPatch.full_name = resolvedName;
        if (Object.keys(legacyPatch).length > 0) {
          await admin.from("students").update(legacyPatch).eq("id", existingStudent.id);
        }
      }
    }

    // Guarantee an active Code 128 barcode exists
    const { data: activeBc } = await admin
      .from("barcodes")
      .select("id")
      .eq("student_id", existingStudent.id)
      .eq("status", "ACTIVE")
      .maybeSingle();

    if (!activeBc) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const { error: bcErr } = await admin.from("barcodes").insert({
          student_id: existingStudent.id,
          barcode_value: generateOpaqueBarcodeValue(),
          barcode_format: "CODE128",
          status: "ACTIVE",
        });
        if (!bcErr) break;
      }
    }

    if (user.user_metadata?.role !== "STUDENT") {
      await admin.auth.admin
        .updateUserById(user.id, {
          user_metadata: {
            ...user.user_metadata,
            role: "STUDENT",
            full_name: existingStudent.full_name,
          },
        })
        .catch(() => null);
    }

    const deviceOutcome = await claimOrValidateStudentDeviceSession(
      admin,
      user.id,
      incomingDeviceToken
    );
    if (!deviceOutcome.allowed) {
      return { ok: false, errorCode: "multi-device-restricted" };
    }

    return {
      ok: true,
      role: "STUDENT",
      created: false,
      deviceToken: deviceOutcome.deviceToken,
    };
  }

  // 4. Auto-provision enrolled transport student profile, student row, and Code 128 barcode
  const derived = deriveStudentDefaultsFromEmail(normalizedEmail, user.user_metadata);
  const officialFullName = rosterEntry.fullName || derived.fullName;

  const [{ data: departments }, { data: academicYears }] = await Promise.all([
    admin
      .from("departments")
      .select("id, code")
      .eq("is_active", true)
      .order("code", { ascending: true }),
    admin
      .from("academic_years")
      .select("id")
      .order("is_current", { ascending: false })
      .order("start_date", { ascending: false })
      .limit(1),
  ]);

  if (!departments?.length || !academicYears?.length) {
    return { ok: false, errorCode: "oauth-failed" };
  }

  const preferredDept =
    derived.candidateBranchCodes
      .map((code) => departments.find((d) => d.code.toUpperCase() === code))
      .find(Boolean) ??
    departments.find((d) => d.code.toUpperCase() === "CSE") ??
    departments[0];

  // Resolve unique student_id & roll_number preferring official Excel Reg No
  let finalIdentifier = rosterEntry.regNo || derived.baseIdentifier;
  const { data: colliding } = await admin
    .from("students")
    .select("student_id, roll_number")
    .or(`student_id.eq.${finalIdentifier},roll_number.eq.${finalIdentifier}`)
    .limit(1);

  if (colliding && colliding.length > 0) {
    const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    finalIdentifier = `${finalIdentifier.slice(0, 27)}_${suffix}`;
  }

  let createdProfileHere = false;
  if (!existingProfile) {
    const { error: profErr } = await admin.from("profiles").insert({
      id: user.id,
      email: normalizedEmail,
      full_name: officialFullName,
      role: "STUDENT",
      is_active: true,
    });
    if (profErr) {
      return { ok: false, errorCode: "oauth-failed" };
    }
    createdProfileHere = true;
  }

  const baseStudentInsert = {
    user_id: user.id,
    student_id: finalIdentifier,
    full_name: officialFullName,
    roll_number: finalIdentifier,
    email: normalizedEmail,
    phone: "Not provided",
    photo_url: derived.avatarUrl,
    department_id: preferredDept.id,
    academic_year_id: academicYears[0].id,
    year: derived.studyYear,
    semester: derived.semester,
    section: "A",
    admission_year: derived.admissionYear,
    status: "ACTIVE",
  };

  let newStudentRes = await admin
    .from("students")
    .insert({
      ...baseStudentInsert,
      bus_number: rosterEntry.busNumber,
      bus_route: rosterEntry.routeName,
      bus_stop: rosterEntry.stopName,
    })
    .select("id")
    .single();

  if (
    newStudentRes.error &&
    /column .* does not exist/i.test(newStudentRes.error.message || "")
  ) {
    newStudentRes = await admin
      .from("students")
      .insert(baseStudentInsert)
      .select("id")
      .single();
  }

  const newStudent = newStudentRes.data;
  const stuErr = newStudentRes.error;

  if (stuErr || !newStudent) {
    if (createdProfileHere) {
      await admin.from("profiles").delete().eq("id", user.id);
    }
    return { ok: false, errorCode: "oauth-failed" };
  }

  let barcodeInserted = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error: bcErr } = await admin.from("barcodes").insert({
      student_id: newStudent.id,
      barcode_value: generateOpaqueBarcodeValue(),
      barcode_format: "CODE128",
      status: "ACTIVE",
    });
    if (!bcErr) {
      barcodeInserted = true;
      break;
    }
  }

  if (!barcodeInserted) {
    await admin.from("students").delete().eq("id", newStudent.id);
    if (createdProfileHere) {
      await admin.from("profiles").delete().eq("id", user.id);
    }
    return { ok: false, errorCode: "oauth-failed" };
  }

  await admin.auth.admin
    .updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        role: "STUDENT",
        full_name: officialFullName,
      },
    })
    .catch(() => null);

  await Promise.all([
    cacheInvalidatePrefix("cache:admin-dashboard"),
    cacheInvalidatePrefix("cache:reports"),
  ]);

  const deviceOutcome = await claimOrValidateStudentDeviceSession(
    admin,
    user.id,
    incomingDeviceToken
  );

  return {
    ok: true,
    role: "STUDENT",
    created: true,
    deviceToken: deviceOutcome.allowed ? deviceOutcome.deviceToken : undefined,
  };
}
