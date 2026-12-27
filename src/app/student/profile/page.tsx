import { requireRole } from "@/lib/auth/session";
import { getActiveDepartments } from "@/lib/data/catalog";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { lookupStaticTransportStudentByEmail } from "@/lib/auth/transport-roster";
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

  const fallbackRoster = lookupStaticTransportStudentByEmail(ctx.student.email);
  const enrichedStudent = {
    ...ctx.student,
    bus_number: ctx.student.bus_number ?? fallbackRoster?.busNumber ?? null,
    bus_route: ctx.student.bus_route ?? fallbackRoster?.routeName ?? null,
    bus_stop: ctx.student.bus_stop ?? fallbackRoster?.stopName ?? null,
  };

  return (
    <StudentProfileClient
      initialStudent={enrichedStudent}
      departments={departments}
    />
  );
}
