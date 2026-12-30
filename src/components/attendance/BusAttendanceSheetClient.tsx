"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Bus,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  MapPin,
  Phone,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Sun,
  Sunset,
  User,
  Users,
  XCircle,
  ScanLine,
} from "lucide-react";
import type {
  BusAttendanceSheetData,
  BusDirectorySummary,
} from "@/lib/data/bus-attendance";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface Props {
  initialBuses: BusDirectorySummary[];
  initialSheet: BusAttendanceSheetData;
  scannerHref?: string | null;
}

export function BusAttendanceSheetClient({
  initialBuses,
  initialSheet,
  scannerHref,
}: Props) {
  const [buses, setBuses] = useState<BusDirectorySummary[]>(initialBuses);
  const [sheet, setSheet] = useState<BusAttendanceSheetData>(initialSheet);
  const [selectedBusNumber, setSelectedBusNumber] = useState<number>(
    initialSheet.busNumber
  );
  const [selectedDate, setSelectedDate] = useState<string>(initialSheet.dateIST);
  const [sessionView, setSessionView] = useState<"COMBINED" | "MORNING" | "EVENING">(
    "COMBINED"
  );
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PRESENT" | "PENDING">(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 200);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSheet = useCallback(
    async (nextBusNum = selectedBusNumber, nextDate = selectedDate) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          busNumber: String(nextBusNum),
          date: nextDate,
        });
        const res = await fetch(`/api/bus-attendance?${qs.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as {
          buses?: BusDirectorySummary[];
          sheet?: BusAttendanceSheetData;
          error?: string;
        };
        if (!res.ok || !json.sheet) {
          setError(json.error || "Unable to load bus attendance sheet.");
          return;
        }
        if (json.buses) setBuses(json.buses);
        setSheet(json.sheet);
      } catch {
        setError("Network error while loading bus attendance sheet.");
      } finally {
        setLoading(false);
      }
    },
    [selectedBusNumber, selectedDate]
  );

  function handleSelectBus(num: number) {
    setSelectedBusNumber(num);
    void loadSheet(num, selectedDate);
  }

  function handleDateChange(nextDate: string) {
    setSelectedDate(nextDate);
    void loadSheet(selectedBusNumber, nextDate);
  }

  const filteredRows = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    return sheet.rows.filter((r) => {
      const relevantStatus =
        sessionView === "MORNING"
          ? r.morningStatus
          : sessionView === "EVENING"
            ? r.eveningStatus
            : r.overallStatus;

      if (statusFilter === "PRESENT" && relevantStatus !== "PRESENT") return false;
      if (statusFilter === "PENDING" && relevantStatus === "PRESENT") return false;

      if (!term) return true;
      return (
        r.fullName.toLowerCase().includes(term) ||
        r.regNo.toLowerCase().includes(term) ||
        (r.stopName && r.stopName.toLowerCase().includes(term)) ||
        (r.departmentCode && r.departmentCode.toLowerCase().includes(term)) ||
        (r.phone && r.phone.toLowerCase().includes(term))
      );
    });
  }, [debouncedSearch, sessionView, sheet.rows, statusFilter]);

  const activeStats = useMemo(() => {
    const total = sheet.rows.length;
    const present =
      sessionView === "MORNING"
        ? sheet.summary.morningPresent
        : sessionView === "EVENING"
          ? sheet.summary.eveningPresent
          : sheet.summary.presentToday;
    const remaining = Math.max(0, total - present);
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, remaining, pct };
  }, [sessionView, sheet.rows.length, sheet.summary]);

  async function handleExportExcel() {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`Bus ${sheet.busNumber} Sheet`);

    ws.mergeCells("A1:I1");
    ws.getCell("A1").value =
      `AMRITA SAI INSTITUTE OF SCIENCE & TECHNOLOGY — BUS ${sheet.busNumber} ATTENDANCE SHEET`;
    ws.getCell("A1").font = { bold: true, size: 13, color: { argb: "FF173F35" } };

    ws.mergeCells("A2:I2");
    ws.getCell("A2").value =
      `Route: ${sheet.routeName} | Date: ${sheet.dateIST} | Session: ${sessionView} | Enrolled: ${activeStats.total} | Present: ${activeStats.present} | Pending/Absent: ${activeStats.remaining}`;
    ws.getCell("A2").font = { size: 10, color: { argb: "FF475569" } };

    const hdr = ws.addRow([
      "S.No",
      "Reg No",
      "Student Name",
      "Branch / Class",
      "Boarding Stop",
      "Phone",
      "Morning Status",
      "Evening Status",
      "Boarding Info",
    ]);
    hdr.eachCell((cell) => {
      cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF173F35" },
      };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });

    for (const r of filteredRows) {
      const branchLabel = r.departmentCode
        ? `${r.departmentCode}${r.year ? ` Yr ${r.year}-${r.section || "A"}` : ""}`
        : "Not Signed In Yet";
      const boardingLabel = r.boardedSelectedBus
        ? `Scanned Bus ${sheet.busNumber}`
        : r.scannedBusNumber
          ? `Scanned Bus ${r.scannedBusNumber}`
          : r.isRosteredOnBus
            ? `Enrolled Bus ${sheet.busNumber}`
            : `Guest Boarder`;

      const row = ws.addRow([
        r.sno,
        r.regNo,
        r.fullName,
        branchLabel,
        r.stopName || "—",
        r.phone || "—",
        r.morningStatus === "PRESENT"
          ? `P (${r.morningMarkedAt || ""})`
          : r.morningStatus === "ABSENT"
            ? "A (Absent)"
            : "Pending",
        r.eveningStatus === "PRESENT"
          ? `P (${r.eveningMarkedAt || ""})`
          : r.eveningStatus === "ABSENT"
            ? "A (Absent)"
            : "Pending",
        boardingLabel,
      ]);

      row.eachCell((cell, idx) => {
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
        if ((idx === 7 || idx === 8) && String(cell.value).startsWith("PRESENT")) {
          cell.font = { bold: true, color: { argb: "FF15803D" } };
        }
      });
    }

    ws.getColumn(1).width = 7;
    ws.getColumn(2).width = 16;
    ws.getColumn(3).width = 30;
    ws.getColumn(4).width = 18;
    ws.getColumn(5).width = 22;
    ws.getColumn(6).width = 15;
    ws.getColumn(7).width = 20;
    ws.getColumn(8).width = 20;
    ws.getColumn(9).width = 20;

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Bus_${sheet.busNumber}_Attendance_${sheet.dateIST}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportPdf() {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFillColor(23, 63, 53);
    doc.rect(10, 10, 277, 17, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(
      `AMRITA SAI — BUS ${sheet.busNumber} INDIVIDUAL ATTENDANCE SHEET`,
      14,
      18
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(
      `Route: ${sheet.routeName} • Date: ${sheet.dateIST} • Session: ${sessionView} • Present: ${activeStats.present}/${activeStats.total} (${activeStats.pct}%)`,
      14,
      24
    );

    const head = [
      [
        "S.No",
        "Reg No",
        "Student Name",
        "Branch",
        "Stop",
        "Phone",
        "Morning",
        "Evening",
        "Boarding",
      ],
    ];
    const body = filteredRows.map((r) => [
      String(r.sno),
      r.regNo,
      r.fullName,
      r.departmentCode
        ? `${r.departmentCode} ${r.year ? `Yr${r.year}-${r.section || "A"}` : ""}`
        : "Unlinked",
      r.stopName || "—",
      r.phone || "—",
      r.morningStatus === "PRESENT"
        ? `P (${r.morningMarkedAt || ""})`
        : r.morningStatus === "ABSENT"
          ? "A"
          : "Pending",
      r.eveningStatus === "PRESENT"
        ? `P (${r.eveningMarkedAt || ""})`
        : r.eveningStatus === "ABSENT"
          ? "A"
          : "Pending",
      r.boardedSelectedBus
        ? `Bus ${sheet.busNumber}`
        : r.isRosteredOnBus
          ? "Enrolled"
          : "Switched",
    ]);

    autoTable(doc, {
      startY: 31,
      head,
      body,
      theme: "grid",
      styles: { fontSize: 7.5, cellPadding: 1.6 },
      headStyles: { fillColor: [23, 63, 53], textColor: [255, 255, 255] },
      didParseCell: (data) => {
        if (data.section === "body" && (data.column.index === 6 || data.column.index === 7)) {
          const v = String(data.cell.raw || "");
          if (v.startsWith("P ")) {
            data.cell.styles.textColor = [21, 128, 61];
            data.cell.styles.fontStyle = "bold";
          } else if (v === "ABSENT") {
            data.cell.styles.textColor = [220, 38, 38];
            data.cell.styles.fontStyle = "bold";
          }
        }
      },
    });

    doc.save(`Bus_${sheet.busNumber}_Attendance_${sheet.dateIST}.pdf`);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#161b22] tracking-tight">
            Individual Bus Attendance Sheet
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Select any college bus to identify every enrolled student, their boarding stop,
            and live Morning &amp; Evening scan attendance.
          </p>
        </div>

        {scannerHref ? (
          <Link
            href={scannerHref}
            className="btn-terracotta group inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold self-start md:self-auto"
          >
            <ScanLine className="w-4 h-4 text-white" />
            <span>Open Bus Scanner</span>
          </Link>
        ) : null}
      </div>

      {/* Bus Selector Strip (All Bus Numbers with Student Counts) */}
      <div className="card-premium rounded-2xl p-4 space-y-3 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#173f35]">
            <Bus className="w-4 h-4 text-[#df6130]" />
            <span>Select Individual Bus ({buses.length} Buses)</span>
          </div>
          <select
            value={selectedBusNumber}
            onChange={(e) => handleSelectBus(Number(e.target.value))}
            aria-label="Quick bus selector"
            className="rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#161b22] sm:w-64"
          >
            {buses.map((b) => (
              <option key={b.busNumber} value={b.busNumber}>
                Bus {b.busNumber} — {b.routeName} ({b.enrolledCount} students)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {buses.map((b) => {
            const active = b.busNumber === selectedBusNumber;
            const isLive = b.tripStatus === "ON_ROUTE";
            return (
              <button
                key={b.busNumber}
                type="button"
                onClick={() => handleSelectBus(b.busNumber)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                  active
                    ? "bg-[#df6130] text-white shadow-sm shadow-[#df6130]/30"
                    : "bg-[#f5f4ef] hover:bg-[#eae8df] text-[#161b22] border border-[#e5e2d9]"
                }`}
              >
                {isLive && (
                  <Radio
                    className={`w-3 h-3 ${active ? "text-white" : "text-emerald-600"}`}
                  />
                )}
                <span>Bus {b.busNumber}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono ${
                    active ? "bg-white/25 text-white" : "bg-white text-slate-600"
                  }`}
                >
                  {b.enrolledCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters & Export Toolbar */}
      <div className="card-premium rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Reg No, Name, Stop..."
              className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] pl-9 pr-3 py-2 text-xs font-medium text-[#161b22] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#df6130]"
            />
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
            aria-label="Attendance date"
            className="rounded-xl border border-[#dcd8ce] bg-white px-3 py-2 text-xs font-semibold text-[#161b22]"
          />

          <div className="inline-flex rounded-xl bg-[#f2f0ea] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSessionView("COMBINED")}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                sessionView === "COMBINED"
                  ? "bg-[#173f35] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Both Sessions
            </button>
            <button
              type="button"
              onClick={() => setSessionView("MORNING")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                sessionView === "MORNING"
                  ? "bg-[#173f35] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sun className="w-3 h-3 text-amber-400" />
              Morning
            </button>
            <button
              type="button"
              onClick={() => setSessionView("EVENING")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                sessionView === "EVENING"
                  ? "bg-[#173f35] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sunset className="w-3 h-3 text-orange-400" />
              Evening
            </button>
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | "PRESENT" | "PENDING")
            }
            aria-label="Filter by attendance status"
            className="rounded-xl border border-[#dcd8ce] bg-white px-3 py-2 text-xs font-semibold text-[#161b22]"
          >
            <option value="ALL">All Students ({sheet.rows.length})</option>
            <option value="PRESENT">Present — P ({activeStats.present})</option>
            <option value="PENDING">Absent / Pending ({activeStats.remaining})</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSheet()}
            className="btn-ivory inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="btn-pine inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5 text-[#ffb08f]" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            className="btn-ivory inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-ivory inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            Print
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Printable Bus Sheet Header + KPIs + Student Identification Table */}
      <div className="card-premium rounded-2xl overflow-hidden">
        {/* Forest Pine Sheet Banner */}
        <div className="bg-[#173f35] text-white px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#df6130] px-3 py-0.5 text-xs font-mono font-bold text-white">
                {sheet.busLabel}
              </span>
              <span className="text-xs font-semibold uppercase tracking-widest text-emerald-200">
                Amrita Sai Transport Sheet • {sheet.dateIST}
              </span>
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl">
              Bus {sheet.busNumber} —{" "}
              {sheet.routeName.replace(/^Bus\s+\d+\s*[—-]\s*/i, "")}
            </h2>
            <p className="text-xs text-emerald-100/85 flex flex-wrap items-center gap-3">
              {sheet.driverPhone && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-3 h-3 text-[#ffb08f]" /> Driver: {sheet.driverPhone}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[#ffb08f]" />
                {sheet.summary.totalEnrolled} Rostered
                {sheet.summary.boardedGuestCount > 0
                  ? ` + ${sheet.summary.boardedGuestCount} Switched`
                  : ""}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
            <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-emerald-100">Total</p>
              <p className="font-display font-extrabold text-lg tabular-nums">
                {activeStats.total}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/30 px-3.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-emerald-100">Present</p>
              <p className="font-display font-extrabold text-lg tabular-nums text-emerald-200">
                {activeStats.present}
              </p>
            </div>
            <div className="rounded-xl bg-[#df6130]/25 border border-[#df6130]/50 px-3.5 py-2">
              <p className="text-[10px] uppercase tracking-wider text-orange-100">
                Rate ({activeStats.remaining} left)
              </p>
              <p className="font-display font-extrabold text-lg tabular-nums">
                {activeStats.pct}%
              </p>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#e5e2d9] bg-[#f7f6f2] text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4 w-14">S.No</th>
                <th className="py-3 px-4">Student Identity</th>
                <th className="py-3 px-4">Reg No</th>
                <th className="py-3 px-4">Branch &amp; Class</th>
                <th className="py-3 px-4">Boarding Stop</th>
                {(sessionView === "COMBINED" || sessionView === "MORNING") && (
                  <th className="py-3 px-4">Morning</th>
                )}
                {(sessionView === "COMBINED" || sessionView === "EVENING") && (
                  <th className="py-3 px-4">Evening</th>
                )}
                <th className="py-3 px-4">Bus Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efede7] text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 text-sm">
                    No students match your current filter on Bus {sheet.busNumber}.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  return (
                    <tr
                      key={`${row.normReg}-${row.sno}`}
                      className="hover:bg-[#faf9f6] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-500">
                        {row.sno}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#173f35]/10 border border-[#173f35]/20 overflow-hidden flex items-center justify-center shrink-0">
                            {row.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={row.photoUrl}
                                alt={row.fullName}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#173f35]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#161b22] truncate">
                              {row.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono truncate">
                              {row.phone
                                ? row.phone
                                : row.hasPortalAccount
                                  ? "Portal Registered"
                                  : "Excel Enrolled (Not signed in yet)"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block rounded-lg bg-[#f2f1ec] px-2.5 py-1 font-mono text-xs font-bold text-[#173f35]">
                          {row.regNo}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {row.departmentCode ? (
                          <span className="font-semibold">
                            {row.departmentCode}
                            {row.year ? ` • Yr ${row.year} Sec ${row.section || "A"}` : ""}
                          </span>
                        ) : (
                          <span className="text-slate-400">Auto-maps on login</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#df6130] shrink-0" />
                          {row.stopName || "—"}
                        </span>
                      </td>

                      {(sessionView === "COMBINED" || sessionView === "MORNING") && (
                        <td className="py-3 px-4">
                          {row.morningStatus === "PRESENT" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              P {row.morningMarkedAt ? `• ${row.morningMarkedAt}` : ""}
                            </span>
                          ) : row.morningStatus === "ABSENT" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[11px] font-bold">
                              <XCircle className="w-3 h-3" />
                              A • Absent
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-500 px-2.5 py-0.5 text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              Pending
                            </span>
                          )}
                        </td>
                      )}

                      {(sessionView === "COMBINED" || sessionView === "EVENING") && (
                        <td className="py-3 px-4">
                          {row.eveningStatus === "PRESENT" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              P {row.eveningMarkedAt ? `• ${row.eveningMarkedAt}` : ""}
                            </span>
                          ) : row.eveningStatus === "ABSENT" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[11px] font-bold">
                              <XCircle className="w-3 h-3" />
                              A • Absent
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-500 px-2.5 py-0.5 text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              Pending
                            </span>
                          )}
                        </td>
                      )}

                      <td className="py-3 px-4 text-xs">
                        {row.boardedSelectedBus ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 text-teal-800 px-2.5 py-0.5 text-[11px] font-bold">
                            Boarded Bus {sheet.busNumber}
                          </span>
                        ) : row.scannedBusNumber ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-bold">
                            Bus {row.scannedBusNumber}
                          </span>
                        ) : !row.isRosteredOnBus ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-800 px-2.5 py-0.5 text-[11px] font-bold">
                            Guest Boarder
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium">
                            Rostered Bus {sheet.busNumber}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
