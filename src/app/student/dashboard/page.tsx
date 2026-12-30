import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getStudentPortalContext } from "@/lib/data/student-portal";
import { getBusFleet } from "@/lib/data/buses";
import { Code128Barcode } from "@/components/barcode/Code128Barcode";
import { StudentDashboardBusesCard } from "@/components/bus/StudentDashboardBusesCard";
import { evaluateBarcodeWindowStatus } from "@/lib/utils/barcode-schedule";
import { lookupStaticTransportStudentByEmail } from "@/lib/auth/transport-roster";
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
  Clock,
  Sun,
  Sunset,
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

  const {
    student,
    activeBarcode,
    register,
    collegeSettings,
    todayIST,
    todayMorningStatus,
    todayMorningMarkedAt,
    todayEveningStatus,
    todayEveningMarkedAt,
  } = ctx;
  const needsProfileCompletion = student.phone === "Not provided";
  const barcodeStatus = evaluateBarcodeWindowStatus(collegeSettings);
  const rosterFallback = lookupStaticTransportStudentByEmail(student.email);
  const assignedBusNumber = student.bus_number ?? rosterFallback?.busNumber ?? null;
  const assignedBusStop = student.bus_stop ?? rosterFallback?.stopName ?? null;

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
        <div className="lg:col-span-7 card-premium rounded-2xl p-6 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#173f35] via-[#2b6b5a] to-[#df6130]" />
          <div className="w-24 h-28 rounded-2xl border-2 border-slate-200/80 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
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
              {assignedBusNumber && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#173f35]/10 border border-[#173f35]/20 text-[#173f35] px-2.5 py-0.5 text-[11px] font-bold">
                  <Bus className="w-3 h-3 text-[#df6130]" />
                  Bus {assignedBusNumber}
                  {assignedBusStop ? ` • ${assignedBusStop}` : ""}
                </span>
              )}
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
                className="btn-terracotta group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
              >
                <Table2 className="w-3.5 h-3.5 text-white transition-transform duration-200 group-hover:scale-110" />
                <span>Open Attendance Register</span>
              </Link>
              <Link
                href="/student/my-barcode"
                className="btn-ivory group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
              >
                <QrCode className="w-3.5 h-3.5 text-[#173f35] transition-transform duration-200 group-hover:scale-110" />
                <span>Download ID Card</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Personal Barcode Widget */}
        <div className="lg:col-span-5 card-premium rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-sm text-slate-900">
                  My Attendance Barcode
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    barcodeStatus.isActive
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {barcodeStatus.isActive ? "ACTIVE" : "INACTIVE"}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {barcodeStatus.statusLabel}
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

      {/* Today's Live Bus Attendance Status (Morning & Evening Slots) */}
      <div className="card-premium rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Today&apos;s Bus Scan Status ({todayIST})
          </p>
          <p className="text-sm font-semibold text-slate-800 mt-0.5">
            Automatically marked <span className="text-emerald-700 font-bold">P</span> when
            scanned by staff, or <span className="text-rose-700 font-bold">A</span> if missed
            after the time slot ends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-semibold text-slate-700">Morning:</span>
            {todayMorningStatus === "PRESENT" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-bold">
                <CheckCircle2 className="w-3 h-3" />
                P {todayMorningMarkedAt ? `• ${todayMorningMarkedAt}` : ""}
              </span>
            ) : todayMorningStatus === "ABSENT" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 font-bold">
                <XCircle className="w-3 h-3" />
                A • Absent
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 text-slate-600 px-2.5 py-0.5 font-semibold">
                <Clock className="w-3 h-3" />
                Pending
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
            <Sunset className="w-3.5 h-3.5 text-orange-500" />
            <span className="font-semibold text-slate-700">Evening:</span>
            {todayEveningStatus === "PRESENT" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-bold">
                <CheckCircle2 className="w-3 h-3" />
                P {todayEveningMarkedAt ? `• ${todayEveningMarkedAt}` : ""}
              </span>
            ) : todayEveningStatus === "ABSENT" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 font-bold">
                <XCircle className="w-3 h-3" />
                A • Absent
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 text-slate-600 px-2.5 py-0.5 font-semibold">
                <Clock className="w-3 h-3" />
                Pending
              </span>
            )}
          </div>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-premium interactive-card rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-slate-800" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Working Days
            </span>
            <CalendarCheck className="w-4 h-4 text-slate-600" />
          </div>
          <p className="font-display font-extrabold text-3xl text-slate-900 mt-2 tabular-nums">
            {register.annualWorkingDays}
          </p>
          <p className="text-xs text-slate-500 mt-1">Academic year {register.calendarYear}</p>
        </div>

        <div className="card-premium interactive-card rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Present
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-display font-extrabold text-3xl text-emerald-700 mt-2 tabular-nums">
            {register.annualP}
          </p>
          <p className="text-xs text-slate-500 mt-1">Verified attendance days</p>
        </div>

        <div className="card-premium interactive-card rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-rose-500" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Absent
            </span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="font-display font-extrabold text-3xl text-rose-700 mt-2 tabular-nums">
            {register.annualA}
          </p>
          <p className="text-xs text-slate-500 mt-1">Finalized working days missed</p>
        </div>

        <div className="card-premium interactive-card rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#13294b] to-teal-500" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Attendance %
            </span>
            <Percent className="w-4 h-4 text-teal-700" />
          </div>
          <p className="font-display font-extrabold text-3xl text-[#13294b] mt-2 tabular-nums">
            {register.annualPercentage}%
          </p>
          <p className="text-xs text-slate-500 mt-1">Overall academic rate</p>
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="card-premium rounded-2xl p-6 space-y-4">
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
        <StudentDashboardBusesCard initialBuses={fleet.buses} />
      )}
    </div>
  );
}
