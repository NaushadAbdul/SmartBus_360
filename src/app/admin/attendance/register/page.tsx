import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRegisterForAnyStudent } from "@/lib/data/student-portal";
import { getISTDateString } from "@/lib/utils/ist-date";
import { CollegeAttendanceRegister } from "@/components/register/CollegeAttendanceRegister";
import { AdminRegisterStudentPicker } from "@/components/admin/AdminRegisterStudentPicker";
import type { AttendanceSession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminAttendanceRegisterPage(
  props: PageProps<"/admin/attendance/register">
) {
  const search = await props.searchParams;
  const admin = createSupabaseAdminClient();

  const [{ data: students }, { data: sessions }] = await Promise.all([
    admin
      .from("students")
      .select("id, student_id, full_name, roll_number, year, section, department:departments(code)")
      .order("full_name"),
    admin.from("attendance_sessions").select("*").eq("is_active", true).order("sort_order"),
  ]);

  const studentList = students ?? [];
  const activeSessions = (sessions ?? []) as AttendanceSession[];
  const defaultMorningSession =
    activeSessions.find((s) => s.code.toUpperCase() === "MORNING") ??
    activeSessions.find((s) => /morning/i.test(s.name)) ??
    null;
  const requestedId =
    typeof search.studentId === "string" ? search.studentId : studentList[0]?.id ?? "";

  const calendarYear = Number(getISTDateString().slice(0, 4));
  const registerData = requestedId
    ? await getRegisterForAnyStudent({
        studentId: requestedId,
        calendarYear,
        sessionId: defaultMorningSession?.id ?? null,
      })
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Student Attendance Register Lookup
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Inspect, print, or export any student&apos;s official 12-month Morning &amp;
            Evening College Attendance Registers.
          </p>
        </div>

        <AdminRegisterStudentPicker
          students={studentList as never[]}
          selectedStudentId={requestedId}
        />
      </div>

      {registerData ? (
        <CollegeAttendanceRegister
          key={registerData.student.id}
          collegeName={
            registerData.collegeSettings?.college_name || "Amrita Sai"
          }
          student={{
            id: registerData.student.id,
            student_id: registerData.student.student_id,
            full_name: registerData.student.full_name,
            roll_number: registerData.student.roll_number,
            year: registerData.student.year,
            semester: registerData.student.semester,
            section: registerData.student.section,
            department_name: registerData.student.department?.name ?? "Department",
            department_code: registerData.student.department?.code ?? "DEPT",
          }}
          initialRegister={registerData.register}
          academicYears={registerData.academicYears}
          sessions={activeSessions}
          initialSessionId={defaultMorningSession?.id ?? "ALL"}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <p className="text-slate-600 text-sm">
            No students registered yet. Register a student to view their Digital College
            Attendance Register.
          </p>
          <Link
            href="/admin/students/add"
            className="inline-flex items-center rounded-xl bg-[#13294b] text-white px-4 py-2 text-xs font-semibold"
          >
            Register Student
          </Link>
        </div>
      )}
    </div>
  );
}
