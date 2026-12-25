import { requireRole } from "@/lib/auth/session";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { StudentIdCard } from "@/components/barcode/StudentIdCard";
import { ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function StudentMyBarcodePage() {
  const profile = await requireRole(["STUDENT"]);
  const ctx = await getStudentPortalContext(profile.id);

  if (!ctx) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        Student profile not linked.
      </div>
    );
  }

  const { student, activeBarcode, collegeSettings } = ctx;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="no-print">
        <h1 className="font-display font-bold text-2xl text-slate-900">
          My Digital ID Card &amp; Barcode
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Present this Code 128 barcode during attendance scanning or download your printable
          student identity card.
        </p>
      </div>

      {activeBarcode ? (
        <StudentIdCard
          collegeName={
            collegeSettings?.college_name ||
            "Smart College of Engineering & Technology"
          }
          collegeShortName={collegeSettings?.college_short_name || "SCET"}
          collegeLogoUrl={collegeSettings?.logo_url}
          student={{
            student_id: student.student_id,
            full_name: student.full_name,
            roll_number: student.roll_number,
            photo_url: student.photo_url,
            year: student.year,
            section: student.section,
            department_code: student.department?.code ?? "DEPT",
            department_name: student.department?.name ?? "Department",
            academic_year_label: student.academic_year?.label,
          }}
          barcodeValue={activeBarcode.barcode_value}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 text-sm text-rose-700">
          No active barcode is assigned to your profile. Please contact administration.
        </div>
      )}

      <div className="rounded-xl bg-slate-100 border border-slate-200 p-4 text-xs text-slate-600 flex items-start gap-2.5 no-print">
        <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
        <p>
          For security, your barcode contains only your unique institutional token and cannot
          be modified or regenerated from the student portal.
        </p>
      </div>
    </div>
  );
}
