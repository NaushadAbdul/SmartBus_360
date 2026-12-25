import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRegisterForAnyStudent } from "@/lib/data/student-portal";
import { getISTDateString } from "@/lib/utils/ist-date";
import { uuidSchema } from "@/lib/validators/schemas";

export async function GET(request: NextRequest) {
  const auth = await requireApiRole(["ADMIN", "STAFF", "STUDENT"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { profile } = auth;
  const { searchParams } = request.nextUrl;
  const requestedStudentId = searchParams.get("studentId") || "";
  const calendarYear =
    Number(searchParams.get("calendarYear")) || Number(getISTDateString().slice(0, 4));
  const academicYearId = searchParams.get("academicYearId");
  const sessionId = searchParams.get("sessionId");

  const admin = createSupabaseAdminClient();
  let targetStudentId = requestedStudentId;

  // Students can ONLY query their own register
  if (profile.role === "STUDENT") {
    const { data: ownStudent } = await admin
      .from("students")
      .select("id")
      .eq("user_id", profile.id)
      .maybeSingle();

    if (!ownStudent) {
      return NextResponse.json({ error: "Student profile not linked" }, { status: 404 });
    }
    targetStudentId = ownStudent.id;
  } else if (!targetStudentId || !uuidSchema.safeParse(targetStudentId).success) {
    return NextResponse.json({ error: "Valid studentId UUID is required" }, { status: 400 });
  }

  const data = await getRegisterForAnyStudent({
    studentId: targetStudentId,
    calendarYear,
    academicYearId,
    sessionId,
  });

  if (!data) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  return NextResponse.json({ register: data.register });
}
