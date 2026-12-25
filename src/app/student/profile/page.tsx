import { requireRole } from "@/lib/auth/session";
import { getActiveDepartments } from "@/lib/data/catalog";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { StudentProfileClient } from "@/components/student/StudentProfileClient";

export const dynamic = "force-dynamic";

export default async function StudentProfilePage() {
  const profile = await requireRole(["STUDENT"]);
  const [ctx, departments] = await Promise.all([
    getStudentPortalContext(profile.id),
    getActiveDepartments(),
  ]);

  if (!ctx) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        Student profile not linked.
      </div>
    );
  }

  return (
    <StudentProfileClient
      initialStudent={ctx.student}
      departments={departments}
    />
  );
}
