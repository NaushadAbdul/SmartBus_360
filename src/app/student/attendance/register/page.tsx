import { requireRole } from "@/lib/auth/session";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { CollegeAttendanceRegister } from "@/components/register/CollegeAttendanceRegister";

export const dynamic = "force-dynamic";

export default async function StudentAttendanceRegisterPage() {
  const profile = await requireRole(["STUDENT"]);
  const ctx = await getStudentPortalContext(profile.id);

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
          Live 12-month attendance sheet synced with PostgreSQL and the institutional Academic
          Calendar.
        </p>
      </div>

      <CollegeAttendanceRegister
        key={student.id}
        collegeName={
          collegeSettings?.college_name || "Smart College of Engineering & Technology"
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
      />
    </div>
  );
}
