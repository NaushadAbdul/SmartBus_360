import { getActiveDepartments, getAcademicYears } from "@/lib/data/catalog";
import { StudentRegistrationForm } from "@/components/admin/StudentRegistrationForm";

export const dynamic = "force-dynamic";

export default async function AddStudentPage() {
  const [departments, academicYears] = await Promise.all([
    getActiveDepartments(),
    getAcademicYears(),
  ]);

  return (
    <StudentRegistrationForm
      departments={departments}
      academicYears={academicYears}
    />
  );
}
