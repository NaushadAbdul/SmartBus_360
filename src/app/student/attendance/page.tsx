import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { formatISTDateTime } from "@/lib/utils/ist-date";
import { CheckCircle2, XCircle, Table2 } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function StudentAttendancePage() {
  const profile = await requireRole(["STUDENT"]);
  const ctx = await getStudentPortalContext(profile.id);

  if (!ctx) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        Student profile not linked.
      </div>
    );
  }

  const { attendanceRecords, sessions, register } = ctx;
  const sessionMap = new Map(sessions.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            My Attendance History
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Verified attendance records for {register.calendarYear} • Overall:{" "}
            <strong className="text-[#13294b]">{register.annualPercentage}%</strong>
          </p>
        </div>
        <Link
          href="/student/attendance/register"
          className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold text-sm px-4 py-2.5"
        >
          <Table2 className="w-4 h-4 text-teal-300" />
          Open Digital Register
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Session</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Recorded Timestamp (IST)</th>
                <th className="px-4 py-3.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendanceRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    No attendance records found for this year.
                  </td>
                </tr>
              ) : (
                attendanceRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {rec.attendance_date}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {sessionMap.get(rec.session_id) ?? "Daily Attendance"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          rec.status === "PRESENT"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {rec.status === "PRESENT" ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatISTDateTime(rec.marked_at)}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500">
                      {rec.source}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
