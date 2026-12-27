import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getBusFleet } from "@/lib/data/buses";
import { getISTDateString } from "@/lib/utils/ist-date";
import { AdminDashboardBusesCard } from "@/components/bus/AdminDashboardBusesCard";
import { ScanLine, ClipboardCheck, ShieldCheck, CheckCircle2, Bus } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function StaffDashboardPage() {
  const profile = await requireRole(["STAFF", "ADMIN"]);
  const admin = createSupabaseAdminClient();
  const today = getISTDateString();

  const [{ count: todayPresentCount }, { count: activeStudentCount }, fleet] =
    await Promise.all([
      admin
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("attendance_date", today)
        .eq("status", "PRESENT"),
      admin
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("status", "ACTIVE"),
      getBusFleet({ includeInactive: false, includeDeviceKey: false }),
    ]);

  const perms = profile.staff_permissions;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Welcome, {profile.full_name}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Authorized Staff Portal • Official Date: <span className="font-mono">{today}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-premium rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#13294b] to-teal-500" />
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Today&apos;s Present
          </p>
          <p className="font-display font-extrabold text-3xl text-slate-900 mt-2 tabular-nums">
            {todayPresentCount ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Out of {activeStudentCount ?? 0} active students
          </p>
        </div>

        <div className="sm:col-span-2 card-premium rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            Admin-Assigned Permissions
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            {[
              { label: "Barcode Scanner", allowed: profile.role === "ADMIN" || perms?.can_scan },
              {
                label: "View Attendance",
                allowed: profile.role === "ADMIN" || perms?.can_view_attendance,
              },
              {
                label: "Correct Attendance",
                allowed: profile.role === "ADMIN" || perms?.can_correct_attendance,
              },
            ].map((p) => (
              <span
                key={p.label}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  p.allowed
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {p.label}: {p.allowed ? "Enabled" : "Restricted"}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(profile.role === "ADMIN" || perms?.can_scan) && (
          <Link
            href="/staff/scan-attendance"
            className="btn-pine group rounded-2xl p-6 flex items-center justify-between"
          >
            <div>
              <h2 className="font-display font-bold text-lg">Open Barcode Scanner</h2>
              <p className="text-xs text-emerald-100/80 mt-1">
                Scan student Code 128 barcodes with your mobile camera
              </p>
            </div>
            <ScanLine className="w-8 h-8 text-[#ffb08f] transition-transform duration-200 group-hover:scale-110" />
          </Link>
        )}

        {(profile.role === "ADMIN" || perms?.can_view_attendance) && (
          <Link
            href="/staff/attendance"
            className="card-premium interactive-card group rounded-2xl p-6 flex items-center justify-between"
          >
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                View Attendance Records
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Inspect daily attendance logs and search students
              </p>
            </div>
            <ClipboardCheck className="w-8 h-8 text-[#173f35] transition-transform duration-200 group-hover:scale-110" />
          </Link>
        )}

        <Link
          href="/staff/live-buses"
          className="card-premium interactive-card group rounded-2xl p-6 flex items-center justify-between"
        >
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">
              Live Bus Tracker (All Buses)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Track every campus bus route, GPS coordinates, ETA, and passenger counts
            </p>
          </div>
          <Bus className="w-8 h-8 text-[#df6130] transition-transform duration-200 group-hover:scale-110" />
        </Link>
      </div>

      {/* Live Campus Bus Tracker & Seat Availability */}
      <AdminDashboardBusesCard
        initialSchemaReady={fleet.schemaReady}
        initialBuses={fleet.buses}
        manageHref="/staff/live-buses"
        manageLabel="Open Full Tracker"
      />
    </div>
  );
}
