"use client";

import { useRouter } from "next/navigation";

interface StudentOption {
  id: string;
  student_id: string;
  full_name: string;
  roll_number: string;
  department: { code: string } | null;
}

export function AdminRegisterStudentPicker({
  students,
  selectedStudentId,
}: {
  students: StudentOption[];
  selectedStudentId: string;
}) {
  const router = useRouter();

  return (
    <select
      value={selectedStudentId}
      onChange={(e) => {
        router.push(`/admin/attendance/register?studentId=${e.target.value}`);
      }}
      aria-label="Select student register"
      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 max-w-md w-full"
    >
      {students.length === 0 ? (
        <option value="">No students available</option>
      ) : (
        students.map((s) => (
          <option key={s.id} value={s.id}>
            {s.full_name} ({s.student_id} • {s.roll_number} • {s.department?.code ?? "—"})
          </option>
        ))
      )}
    </select>
  );
}
