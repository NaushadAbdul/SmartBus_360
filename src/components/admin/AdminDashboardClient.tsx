"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Users,
  UserCheck,
  UserX,
  Percent,
  ScanLine,
  UserPlus,
  Building2,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type { AdminDashboardMetrics } from "@/lib/data/admin-dashboard";
import { formatISTDateTime } from "@/lib/utils/ist-date";

interface Props {
  initialMetrics: AdminDashboardMetrics;
}

export function AdminDashboardClient({ initialMetrics }: Props) {
  const [selectedDept, setSelectedDept] = useState<string>("ALL");

  const activeDeptObj =
    selectedDept === "ALL"
      ? null
      : initialMetrics.departments.find((d) => d.id === selectedDept) ?? null;

  const kpiTotal = activeDeptObj ? activeDeptObj.totalStudents : initialMetrics.totalStudents;
  const kpiActive = activeDeptObj ? activeDeptObj.activeStudents : initialMetrics.activeStudents;
  const kpiPresent = activeDeptObj ? activeDeptObj.todayPresent : initialMetrics.todayPresent;
  const kpiAbsent = activeDeptObj
    ? Math.max(0, activeDeptObj.activeStudents - activeDeptObj.todayPresent)
    : initialMetrics.todayAbsent;
  const kpiPct = activeDeptObj ? activeDeptObj.attendancePct : initialMetrics.todayPercentage;

  const maxTrendCount = Math.max(
    1,
    ...initialMetrics.monthlyTrends.map((m) => m.presentCount + m.absentCount)
  );

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight">
            Admin Overview
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live institutional attendance telemetry for{" "}
            <span className="font-mono font-semibold text-slate-700">
              {initialMetrics.todayDate}
            </span>{" "}
            (Asia/Kolkata)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            aria-label="Filter dashboard by department"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="ALL">All Departments</option>
            {initialMetrics.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <Link
            href="/admin/students/add"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm px-4 py-2.5 transition-colors"
          >
            <UserPlus className="w-4 h-4 text-teal-700" />
            Register Student
          </Link>

          <Link
            href="/admin/scan-attendance"
            className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold text-sm px-4 py-2.5 transition-colors shadow-sm"
          >
            <ScanLine className="w-4 h-4 text-teal-300" />
            Open Scanner
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {[
          {
            label: "Registered Students",
            value: kpiTotal,
            sub: `${kpiActive} Active`,
            icon: Users,
            tone: "bg-slate-900 text-white",
          },
          {
            label: "Active Enrollment",
            value: kpiActive,
            sub: "Eligible for scanning",
            icon: UserCheck,
            tone: "bg-teal-50 text-teal-700 border-teal-200",
          },
          {
            label: "Present Today",
            value: kpiPresent,
            sub: "Verified barcode / manual",
            icon: CheckCircle2,
            tone: "bg-emerald-50 text-emerald-700 border-emerald-200",
          },
          {
            label: "Unmarked / Absent",
            value: kpiAbsent,
            sub: "Pending or absent today",
            icon: UserX,
            tone: "bg-rose-50 text-rose-700 border-rose-200",
          },
          {
            label: "Today's Attendance",
            value: `${kpiPct}%`,
            sub: "Live completion rate",
            icon: Percent,
            tone: "bg-sky-50 text-sky-700 border-sky-200",
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <span className={`p-2 rounded-xl border ${card.tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3">
                <p className="font-display font-extrabold text-3xl text-slate-900">
                  {card.value}
                </p>
                <p className="text-xs text-slate-500 mt-1">{card.sub}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Department Breakdown & Monthly Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Department-wise Attendance
              </h2>
            </div>
            <span className="text-xs text-slate-500">Today</span>
          </div>

          <div className="space-y-3.5">
            {initialMetrics.departments.length === 0 ? (
              <p className="text-sm text-slate-500">No departments found.</p>
            ) : (
              initialMetrics.departments.map((dept) => (
                <div key={dept.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div>
                      <span className="font-semibold text-slate-800">{dept.code}</span>
                      <span className="text-slate-500 text-xs ml-2">
                        ({dept.todayPresent}/{dept.activeStudents} active)
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900">
                      {dept.attendancePct}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#13294b] to-teal-500 transition-all"
                      style={{ width: `${Math.min(100, dept.attendancePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-700" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Monthly &amp; Annual Attendance Trends
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Present
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-400" /> Absent
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end h-48 pt-4 border-b border-slate-200 pb-2">
            {initialMetrics.monthlyTrends.map((m) => {
              const presentHeight = Math.round((m.presentCount / maxTrendCount) * 140);
              const absentHeight = Math.round((m.absentCount / maxTrendCount) * 140);
              return (
                <div key={m.month} className="flex flex-col items-center justify-end h-full gap-1">
                  <div className="w-full max-w-[26px] flex flex-col justify-end items-stretch gap-0.5">
                    {absentHeight > 0 && (
                      <div
                        title={`${m.month} Absent: ${m.absentCount}`}
                        className="bg-rose-400 rounded-t-sm"
                        style={{ height: `${Math.max(3, absentHeight)}px` }}
                      />
                    )}
                    {presentHeight > 0 ? (
                      <div
                        title={`${m.month} Present: ${m.presentCount} (${m.attendancePct}%)`}
                        className="bg-emerald-500 rounded-t-sm"
                        style={{ height: `${Math.max(4, presentHeight)}px` }}
                      />
                    ) : (
                      <div className="h-1 bg-slate-200 rounded-xs" />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-600">{m.month}</span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Aggregated directly from verified PostgreSQL attendance records for the current year.
          </p>
        </div>
      </div>

      {/* Live Tables: Recent Scans, Recent Attendance, Recent Registrations */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Barcode Scans */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-slate-900">
              Recent Barcode Scans
            </h2>
            <Link href="/admin/scan-attendance" className="text-xs font-semibold text-teal-700 hover:underline">
              Scanner
            </Link>
          </div>
          <div className="space-y-2.5">
            {initialMetrics.recentScans.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No barcode scans recorded yet.</p>
            ) : (
              initialMetrics.recentScans.map((scan) => (
                <div
                  key={scan.id}
                  className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {scan.student_name || scan.barcode_value}
                    </p>
                    <p className="text-xs text-slate-500 font-mono truncate">
                      {scan.barcode_value} • {formatISTDateTime(scan.scanned_at)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      scan.result === "SUCCESS"
                        ? "bg-emerald-100 text-emerald-800"
                        : scan.result === "DUPLICATE"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {scan.result === "SUCCESS" ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {scan.result}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Attendance Records */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-slate-900">
              Recent Attendance Records
            </h2>
            <Link href="/admin/attendance" className="text-xs font-semibold text-teal-700 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-2.5">
            {initialMetrics.recentAttendance.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No attendance entries yet.</p>
            ) : (
              initialMetrics.recentAttendance.map((att) => (
                <div
                  key={att.id}
                  className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {att.student_name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {att.department_code} • {att.roll_number} • {att.session_name}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        att.status === "PRESENT"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {att.status}
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3" />
                      {att.attendance_date}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Student Registrations */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-slate-900">
              Recent Registrations
            </h2>
            <Link href="/admin/students" className="text-xs font-semibold text-teal-700 hover:underline">
              Directory
            </Link>
          </div>
          <div className="space-y-2.5">
            {initialMetrics.recentRegistrations.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No students registered yet.</p>
            ) : (
              initialMetrics.recentRegistrations.map((stu) => (
                <Link
                  key={stu.id}
                  href={`/admin/students/${stu.id}`}
                  className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-100 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {stu.full_name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {stu.student_id} • {stu.department_code} Yr {stu.year}-{stu.section}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      stu.status === "ACTIVE"
                        ? "bg-teal-100 text-teal-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {stu.status}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
