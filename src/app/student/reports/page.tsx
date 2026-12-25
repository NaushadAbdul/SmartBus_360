import { requireRole } from "@/lib/auth/session";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { StudentReportsClient } from "@/components/student/StudentReportsClient";

export const dynamic = "force-dynamic";

export default async function StudentReportsPage() {
  const profile = await requireRole(["STUDENT"]);
  const ctx = await getStudentPortalContext(profile.id);

  if (!ctx) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        Student profile not linked.
      </div>
    );
  }

  return (
    <StudentReportsClient
      collegeName={
        ctx.collegeSettings?.college_name || "Smart College of Engineering & Technology"
      }
      student={{
        student_id: ctx.student.student_id,
        full_name: ctx.student.full_name,
        roll_number: ctx.student.roll_number,
        department_name: ctx.student.department?.name ?? "Department",
        year: ctx.student.year,
        section: ctx.student.section,
      }}
      register={ctx.register}
    />
  );
}
