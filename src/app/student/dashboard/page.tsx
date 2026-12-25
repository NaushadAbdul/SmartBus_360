import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { getBusFleet } from "@/lib/data/buses";
import { Code128Barcode } from "@/components/barcode/Code128Barcode";
import {
  User,
  QrCode,
  Table2,
  CheckCircle2,
  XCircle,
  Percent,
  CalendarCheck,
  ArrowRight,
  Bus,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const profile = await requireRole(["STUDENT"]);
  const [ctx, fleet] = await Promise.all([
    getStudentPortalContext(profile.id),
    getBusFleet({ includeInactive: false, includeDeviceKey: false }),
  ]);

  if (!ctx) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <h1 className="font-display font-bold text-xl text-slate-900">
          Student Profile Not Linked
        </h1>
        <p className="text-sm text-slate-600">
          Your account is authenticated, but no student record is linked to your profile yet.
          Please contact your college administrator.
        </p>
      </div>
    );
  }

  const { student, activeBarcode, register } = ctx;
  const needsProfileCompletion = student.phone === "Not provided";

  return (
    <div className="space-y-6">
      {needsProfileCompletion && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-900">
            <p className="font-semibold">
              Your profile &amp; attendance barcode were auto-created from your{" "}
              <span className="font-mono">@amritasai.org.in</span> account.
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              Please review your Name, Branch, Year, Section &amp; add your Phone Number.
            </p>
          </div>
          <Link
            href="/student/profile"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-900 hover:bg-amber-950 text-white px-4 py-2 text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            Complete Profile <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Identity & Personal Barcode Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="w-24 h-28 rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
            {student.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={student.photo_url}
                alt={student.full_name}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-10 h-10 text-slate-400" />
            )}
          </div>
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-teal-100 text-teal-800 px-2.5 py-0.5 text-[11px] font-bold">
                {student.status}
              </span>
              <span className="font-mono text-xs text-slate-500">{student.student_id}</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl text-slate-900 truncate">
              {student.full_name}
            </h1>
            <p className="text-sm text-slate-600">
              {student.department?.name} ({student.department?.code})
            </p>
            <p className="text-xs text-slate-500">
              Roll No: <span className="font-mono font-semibold">{student.roll_number}</span> •
              Year {student.year} • Semester {student.semester} • Section {student.section}
            </p>
            <div className="pt-2 flex flex-wrap gap-2">
              <Link
                href="/student/attendance/register"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white px-3.5 py-2 text-xs font-semibold"
              >
                <Table2 className="w-3.5 h-3.5 text-teal-300" />
                Open Attendance Register
              </Link>
              <Link
                href="/student/my-barcode"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2 text-xs font-semibold"
              >
                <QrCode className="w-3.5 h-3.5 text-teal-700" />
                Download ID Card
              </Link>
            </div>
          </div>
        </div>

        {/* Personal Barcode Widget */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-sm text-slate-900">
                My Attendance Barcode
              </h2>
              <p className="text-xs text-slate-500">
                Show this Code 128 barcode at scan checkpoints
              </p>
            </div>
            <Link
              href="/student/my-barcode"
              className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
            >
              Full Card <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {activeBarcode ? (
            <div className="mt-3 p-3 rounded-xl border border-slate-100 bg-slate-50 flex justify-center">
              <Code128Barcode value={activeBarcode.barcode_value} height={52} width={1.7} />
            </div>
          ) : (
            <p className="text-xs text-rose-600 mt-4">No active barcode assigned.</p>
          )}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Working Days
            </span>
            <CalendarCheck className="w-4 h-4 text-slate-600" />
          </div>
          <p className="font-display font-extrabold text-3xl text-slate-900 mt-2">
            {register.annualWorkingDays}
          </p>
          <p className="text-xs text-slate-500 mt-1">Academic year {register.calendarYear}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Present
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-display font-extrabold text-3xl text-emerald-700 mt-2">
            {register.annualP}
          </p>
          <p className="text-xs text-slate-500 mt-1">Verified attendance days</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Absent
            </span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="font-display font-extrabold text-3xl text-rose-700 mt-2">
            {register.annualA}
          </p>
          <p className="text-xs text-slate-500 mt-1">Finalized working days missed</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Attendance %
            </span>
            <Percent className="w-4 h-4 text-teal-700" />
          </div>
          <p className="font-display font-extrabold text-3xl text-[#13294b] mt-2">
            {register.annualPercentage}%
          </p>
          <p className="text-xs text-slate-500 mt-1">Overall academic rate</p>
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-900">
            Monthly Attendance Summary ({register.calendarYear})
          </h2>
          <Link
            href="/student/attendance/register"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            View 12×31 Register
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {register.months.map((m) => (
            <div
              key={m.monthName}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{m.monthName}</span>
                <span className="font-mono text-xs font-extrabold text-[#13294b]">
                  {m.percentage}%
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono">
                P: <strong className="text-emerald-700">{m.totalP}</strong> • A:{" "}
                <strong className="text-rose-700">{m.totalA}</strong>
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Live Campus Buses & Seat Availability */}
      {fleet.schemaReady && fleet.buses.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bus className="w-5 h-5 text-teal-700" />
              <div>
                <h2 className="font-display font-bold text-base text-slate-900">
                  Live Campus Buses &amp; Seat Availability
                </h2>
                <p className="text-xs text-slate-500">
                  Student counts update automatically when boarding barcodes are scanned —
                  switch to another bus on your corridor if your bus is full.
                </p>
              </div>
            </div>
            <Link
              href="/student/bus-tracker"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white px-4 py-2 text-xs font-semibold shrink-0 self-start sm:self-auto"
            >
              Open Live Bus Map <ArrowRight className="w-3.5 h-3.5 text-teal-300" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[...fleet.buses]
              .sort((a, b) => {
                const aLive = a.trip_status === "ON_ROUTE" ? 1 : 0;
                const bLive = b.trip_status === "ON_ROUTE" ? 1 : 0;
                return bLive - aLive || (b.boarded_count ?? 0) - (a.boarded_count ?? 0);
              })
              .slice(0, 6)
              .map((bus) => {
                const cap = bus.capacity ?? 50;
                const boarded = bus.boarded_count ?? 0;
                const pct = Math.min(100, Math.round((boarded / Math.max(1, cap)) * 100));
                const isFull = boarded >= cap;
                const isOnRoute = bus.trip_status === "ON_ROUTE";

                return (
                  <Link
                    key={bus.id}
                    href="/student/bus-tracker"
                    className="rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 p-3.5 space-y-2 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-xs text-[#13294b]">
                        <Bus className="w-3.5 h-3.5 text-teal-700" />
                        {bus.bus_number}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isFull
                            ? "bg-rose-100 text-rose-800"
                            : isOnRoute
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {isFull ? "FULL" : isOnRoute ? "ON ROUTE" : bus.trip_status}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700 truncate">
                      {bus.route_name}
                    </p>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Users className="w-3 h-3 text-teal-700" />
                          {boarded} / {cap} students
                        </span>
                        <span className={isFull ? "text-rose-700 font-bold" : "text-teal-800 font-bold"}>
                          {isFull ? "0 left" : `${cap - boarded} seats`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isFull ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-teal-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
