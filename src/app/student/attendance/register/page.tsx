import { requireRole } from "@/lib/auth/session";
import { getActiveSessions } from "@/lib/data/catalog";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { CollegeAttendanceRegister } from "@/components/register/CollegeAttendanceRegister";

export const dynamic = "force-dynamic";

export default async function StudentAttendanceRegisterPage() {
  const [profile, activeSessions] = await Promise.all([
    requireRole(["STUDENT"]),
    getActiveSessions(),
  ]);
  const defaultMorningSession =
    activeSessions.find((s) => s.code.toUpperCase() === "MORNING") ??
    activeSessions.find((s) => /morning/i.test(s.name)) ??
    null;

  const ctx = await getStudentPortalContext(
    profile.id,
    defaultMorningSession?.id ?? null
  );

  if (!ctx) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        Student profile not linked.
      </div>
    );
  }

  const { student, register, academicYears, sessions, collegeSettings } = ctx;

  return (
    <div className="space-y-4">
      <div className="no-print">
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Digital College Attendance Register
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Live 12-month Morning &amp; Evening attendance sheets synced with PostgreSQL and
          the institutional Academic Calendar.
        </p>
      </div>

      <CollegeAttendanceRegister
        key={student.id}
        collegeName={
          collegeSettings?.college_name || "Amrita Sai"
        }
        student={{
          id: student.id,
          student_id: student.student_id,
          full_name: student.full_name,
          roll_number: student.roll_number,
          year: student.year,
          semester: student.semester,
          section: student.section,
          department_name: student.department?.name ?? "Department",
          department_code: student.department?.code ?? "DEPT",
        }}
        initialRegister={register}
        academicYears={academicYears}
        sessions={sessions}
        initialSessionId={defaultMorningSession?.id ?? "ALL"}
      />
    </div>
  );
}
