"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Users,
  UserCheck,
  UserX,
  Percent,
  Bus,
  UserPlus,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  Power,
  Loader2,
  Sun,
  Sunset,
} from "lucide-react";
import type { AdminDashboardMetrics } from "@/lib/data/admin-dashboard";
import type { BusWithRelations, CollegeSettings } from "@/types/database";
import { formatISTDateTime } from "@/lib/utils/ist-date";
import { evaluateBarcodeWindowStatus } from "@/lib/utils/barcode-schedule";
import { AdminDashboardBusesCard } from "@/components/bus/AdminDashboardBusesCard";

interface Props {
  initialMetrics: AdminDashboardMetrics;
  initialSettings?: CollegeSettings | null;
  busSchemaReady?: boolean;
  initialBuses?: BusWithRelations[];
}

export function AdminDashboardClient({
  initialMetrics,
  initialSettings = null,
  busSchemaReady = false,
  initialBuses = [],
}: Props) {
  const [selectedBus, setSelectedBus] = useState<string>("ALL");

  // Barcode activation schedule & status controls
  const [scheduleEnabled, setScheduleEnabled] = useState<boolean>(
    initialSettings?.barcode_schedule_enabled ?? true
  );
  const [forceActive, setForceActive] = useState<boolean | null>(
    initialSettings?.barcode_force_active ?? null
  );
  const [morningStart, setMorningStart] = useState<string>(
    initialSettings?.morning_start_time ?? "07:30"
  );
  const [morningEnd, setMorningEnd] = useState<string>(
    initialSettings?.morning_end_time ?? "10:30"
  );
  const [eveningStart, setEveningStart] = useState<string>(
    initialSettings?.evening_start_time ?? "16:00"
  );
  const [eveningEnd, setEveningEnd] = useState<string>(
    initialSettings?.evening_end_time ?? "19:00"
  );
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleMsg, setScheduleMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const liveBarcodeWindow = useMemo(
    () =>
      evaluateBarcodeWindowStatus({
        barcode_schedule_enabled: scheduleEnabled,
        barcode_force_active: forceActive,
        morning_start_time: morningStart,
        morning_end_time: morningEnd,
        evening_start_time: eveningStart,
        evening_end_time: eveningEnd,
      }),
    [scheduleEnabled, forceActive, morningStart, morningEnd, eveningStart, eveningEnd]
  );

  async function saveBarcodeSchedule(overrideForce?: boolean | null) {
    const targetForce = overrideForce !== undefined ? overrideForce : forceActive;
    if (overrideForce !== undefined) {
      setForceActive(overrideForce);
    }
    setSavingSchedule(true);
    setScheduleMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_BARCODE_SCHEDULE",
          barcode_schedule_enabled: scheduleEnabled,
          barcode_force_active: targetForce,
          morning_start_time: morningStart,
          morning_end_time: morningEnd,
          evening_start_time: eveningStart,
          evening_end_time: eveningEnd,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setScheduleMsg({
          type: "err",
          text: json.error || "Failed to save barcode active schedule.",
        });
        return;
      }
      setScheduleMsg({
        type: "ok",
        text: "Barcode active schedule updated & synced to scanner and student portal.",
      });
    } catch {
      setScheduleMsg({
        type: "err",
        text: "Network error while updating barcode schedule.",
      });
    } finally {
      setSavingSchedule(false);
    }
  }

  const activeBusObj =
    selectedBus === "ALL"
      ? null
      : initialMetrics.buses.find((b) => String(b.busNumber) === selectedBus) ?? null;

  const kpiTotal = activeBusObj ? activeBusObj.totalStudents : initialMetrics.totalStudents;
  const kpiActive = activeBusObj ? activeBusObj.activeStudents : initialMetrics.activeStudents;
  const kpiPresent = activeBusObj ? activeBusObj.todayPresent : initialMetrics.todayPresent;
  const kpiAbsent = activeBusObj
    ? activeBusObj.todayAbsent
    : initialMetrics.todayAbsent;
  const kpiPct = activeBusObj ? activeBusObj.attendancePct : initialMetrics.todayPercentage;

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
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedBus}
            onChange={(e) => setSelectedBus(e.target.value)}
            aria-label="Filter dashboard by bus"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500 max-w-xs"
          >
            <option value="ALL">All Buses ({initialMetrics.buses.length})</option>
            {initialMetrics.buses.map((b) => (
              <option key={b.busNumber} value={String(b.busNumber)}>
                {b.routeName}
              </option>
            ))}
          </select>

          <Link
            href="/admin/students/add"
            className="btn-ivory group inline-flex items-center gap-2 min-h-[42px] rounded-full font-semibold text-sm px-4 py-2.5"
          >
            <UserPlus className="w-4 h-4 text-[#173f35] transition-transform duration-200 group-hover:scale-110" />
            <span>Register Student</span>
          </Link>

          <Link
            href="/admin/bus-attendance"
            className="btn-terracotta group inline-flex items-center gap-2 min-h-[42px] rounded-full font-bold text-sm px-5 py-2.5"
          >
            <Bus className="w-4 h-4 text-white transition-transform duration-200 group-hover:scale-110" />
            <span>Bus Attendance Sheet</span>
          </Link>
        </div>
      </div>

      {/* Barcode Active Schedule & Instant Control Panel */}
      <div className="card-premium rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span
              className={`p-2.5 rounded-xl border shrink-0 shadow-xs ${
                liveBarcodeWindow.isActive
                  ? "bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700 border-emerald-200/80"
                  : "bg-gradient-to-br from-amber-50 to-orange-50 text-amber-700 border-amber-200/80"
              }`}
            >
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-bold text-base text-slate-900">
                  Active Barcode Schedule (Morning &amp; Evening)
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                    liveBarcodeWindow.isActive
                      ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                      : "bg-rose-50 text-rose-800 border-rose-300"
                  }`}
                >
                  {liveBarcodeWindow.isActive ? (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                    </span>
                  ) : (
                    <Power className="w-3 h-3" />
                  )}
                  {liveBarcodeWindow.statusLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {liveBarcodeWindow.detailMessage} (Current IST:{" "}
                <span className="font-mono font-semibold text-slate-700">
                  {liveBarcodeWindow.currentTimeIST}
                </span>
                )
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-100 p-1 gap-1 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => void saveBarcodeSchedule(null)}
              disabled={savingSchedule}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all duration-200 active:scale-95 ${
                forceActive === null
                  ? "bg-[#173f35] text-white shadow-xs"
                  : "text-slate-600 hover:bg-white hover:text-slate-900"
              }`}
            >
              Auto Schedule
            </button>
            <button
              type="button"
              onClick={() => void saveBarcodeSchedule(true)}
              disabled={savingSchedule}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all duration-200 active:scale-95 ${
                forceActive === true
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-white hover:text-emerald-700"
              }`}
            >
              Activate Barcode Now
            </button>
            <button
              type="button"
              onClick={() => void saveBarcodeSchedule(false)}
              disabled={savingSchedule}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all duration-200 active:scale-95 ${
                forceActive === false
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-white hover:text-rose-700"
              }`}
            >
              Pause Scanning
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 items-end">
          <div className="md:col-span-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              Morning Active Time (IST)
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={morningStart}
                onChange={(e) => setMorningStart(e.target.value)}
                aria-label="Morning barcode start time"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900"
              />
              <span className="text-xs text-slate-400 font-semibold">to</span>
              <input
                type="time"
                value={morningEnd}
                onChange={(e) => setMorningEnd(e.target.value)}
                aria-label="Morning barcode end time"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900"
              />
            </div>
          </div>

          <div className="md:col-span-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Sunset className="w-3.5 h-3.5 text-orange-500" />
              Evening Active Time (IST • e.g. 16:00 = 4 PM)
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={eveningStart}
                onChange={(e) => setEveningStart(e.target.value)}
                aria-label="Evening barcode start time"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900"
              />
              <span className="text-xs text-slate-400 font-semibold">to</span>
              <input
                type="time"
                value={eveningEnd}
                onChange={(e) => setEveningEnd(e.target.value)}
                aria-label="Evening barcode end time"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900"
              />
            </div>
          </div>

          <div className="md:col-span-4 flex flex-col sm:flex-row md:flex-col lg:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => setScheduleEnabled(e.target.checked)}
                className="w-4 h-4 accent-teal-600 rounded"
              />
              Enforce Schedule
            </label>
            <button
              type="button"
              onClick={() => void saveBarcodeSchedule()}
              disabled={savingSchedule}
              className="btn-pine group inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl font-semibold text-xs px-4 py-2.5"
            >
              {savingSchedule ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-[#ffb08f] transition-transform duration-200 group-hover:rotate-12" />
              )}
              <span>Save Time Schedule</span>
            </button>
          </div>
        </div>

        {scheduleMsg && (
          <div
            className={`rounded-xl px-3.5 py-2 text-xs font-medium flex items-center gap-2 ${
              scheduleMsg.type === "ok"
                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                : "bg-rose-50 border border-rose-200 text-rose-800"
            }`}
          >
            {scheduleMsg.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{scheduleMsg.text}</span>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {[
          {
            label: "Registered Students",
            value: kpiTotal,
            sub: activeBusObj
              ? `${activeBusObj.busLabel} bus roster`
              : `${kpiActive} Active across ${initialMetrics.buses.length} buses`,
            icon: Users,
            tone: "bg-slate-900 text-white",
          },
          {
            label: "Active Enrollment",
            value: kpiActive,
            sub: activeBusObj
              ? `${activeBusObj.routeName}`
              : "Eligible bus transport roster",
            icon: UserCheck,
            tone: "bg-teal-50 text-teal-700 border-teal-200",
          },
          {
            label: "Present Today",
            value: kpiPresent,
            sub: "Verified staff bus scans / manual",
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
            sub: "Live bus attendance rate",
            icon: Percent,
            tone: "bg-sky-50 text-sky-700 border-sky-200",
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.045, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="card-premium interactive-card rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between"
            >
              <div
                className={`absolute inset-x-0 top-0 h-1 ${
                  idx === 0
                    ? "bg-[#173f35]"
                    : idx === 1
                      ? "bg-emerald-600"
                      : idx === 2
                        ? "bg-teal-500"
                        : idx === 3
                          ? "bg-[#df6130]"
                          : "bg-amber-500"
                }`}
              />
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <span className={`p-2 rounded-xl border ${card.tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3">
                <p className="font-display font-extrabold text-3xl text-slate-900 tabular-nums">
                  {card.value}
                </p>
                <p className="text-xs text-slate-500 mt-1">{card.sub}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Bus-wise Attendance Breakdown & Monthly Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 card-premium rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bus className="w-4 h-4 text-[#df6130]" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Bus-wise Attendance
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {selectedBus !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSelectedBus("ALL")}
                  className="text-[11px] font-semibold text-[#df6130] hover:underline cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
              <Link
                href="/admin/bus-attendance"
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Staff Sheets
              </Link>
            </div>
          </div>

          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1.5">
            {initialMetrics.buses.length === 0 ? (
              <p className="text-sm text-slate-500">No buses found.</p>
            ) : (
              initialMetrics.buses.map((bus) => {
                const isSelected = selectedBus === String(bus.busNumber);
                const shortRoute = bus.routeName.replace(/^Bus\s+\d+\s*[—-]\s*/i, "");
                return (
                  <button
                    key={bus.busNumber}
                    type="button"
                    onClick={() =>
                      setSelectedBus(isSelected ? "ALL" : String(bus.busNumber))
                    }
                    className={`w-full text-left space-y-1.5 rounded-xl p-2 -mx-2 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-teal-50/80 ring-1 ring-teal-300"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900">
                          {bus.busLabel}
                        </span>
                        <span className="text-slate-500 text-xs ml-1.5 truncate">
                          • {shortRoute}
                        </span>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        <span className="text-slate-500 text-xs tabular-nums">
                          ({bus.todayPresent}/{bus.activeStudents})
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums w-11 text-right">
                          {bus.attendancePct}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSelected
                            ? "bg-gradient-to-r from-[#df6130] to-amber-500"
                            : "bg-gradient-to-r from-[#173f35] to-teal-500"
                        }`}
                        style={{ width: `${Math.min(100, bus.attendancePct)}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 card-premium rounded-2xl p-6">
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
        <div className="card-premium rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-slate-900">
              Recent Barcode Scans
            </h2>
            <Link href="/admin/bus-attendance" className="text-xs font-semibold text-teal-700 hover:underline">
              Bus Sheets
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
        <div className="card-premium rounded-2xl p-5">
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
        <div className="card-premium rounded-2xl p-5">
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

      {/* Live Campus Bus Tracker & Seat Availability */}
      <AdminDashboardBusesCard
        initialSchemaReady={busSchemaReady}
        initialBuses={initialBuses}
      />
    </div>
  );
}
