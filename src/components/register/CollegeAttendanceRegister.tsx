"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Sun,
  Sunset,
  Layers,
} from "lucide-react";
import type { CollegeAttendanceRegisterData } from "@/lib/attendance/register-engine";
import type { AcademicYear, AttendanceSession } from "@/types/database";

interface RegisterStudentInfo {
  id: string;
  student_id: string;
  full_name: string;
  roll_number: string;
  year: number;
  semester: number;
  section: string;
  department_name: string;
  department_code: string;
}

interface Props {
  collegeName: string;
  student: RegisterStudentInfo;
  initialRegister: CollegeAttendanceRegisterData;
  academicYears: AcademicYear[];
  sessions: AttendanceSession[];
  initialSessionId?: string;
  apiEndpoint?: string;
}

export function CollegeAttendanceRegister({
  collegeName,
  student,
  initialRegister,
  academicYears,
  sessions,
  initialSessionId,
  apiEndpoint = "/api/register",
}: Props) {
  const morningSession = useMemo(
    () =>
      sessions.find((s) => s.code.toUpperCase() === "MORNING") ??
      sessions.find((s) => /morning/i.test(s.name)) ??
      null,
    [sessions]
  );

  const eveningSession = useMemo(
    () =>
      sessions.find((s) => s.code.toUpperCase() === "EVENING") ??
      sessions.find((s) => s.code.toUpperCase() === "AFTERNOON") ??
      sessions.find((s) => /evening|afternoon/i.test(s.name)) ??
      null,
    [sessions]
  );

  const [register, setRegister] = useState<CollegeAttendanceRegisterData>(initialRegister);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>(
    academicYears.find((y) => y.label === initialRegister.academicYearLabel)?.id ??
      academicYears[0]?.id ??
      ""
  );
  const [calendarYear, setCalendarYear] = useState<number>(initialRegister.calendarYear);
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    initialSessionId ?? morningSession?.id ?? "ALL"
  );
  const [viewMode, setViewMode] = useState<"ANNUAL" | "MONTHLY">("ANNUAL");
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(new Date().getMonth());
  const [loading, setLoading] = useState(false);

  const activeSheetMeta = useMemo(() => {
    if (morningSession && selectedSessionId === morningSession.id) {
      return {
        kind: "MORNING" as const,
        bannerTitle: "MORNING ATTENDANCE REGISTER",
        sheetLabel: morningSession.name,
        filePrefix: "Morning_Attendance_Register",
      };
    }
    if (eveningSession && selectedSessionId === eveningSession.id) {
      return {
        kind: "EVENING" as const,
        bannerTitle: "EVENING ATTENDANCE REGISTER",
        sheetLabel: eveningSession.name,
        filePrefix: "Evening_Attendance_Register",
      };
    }
    if (selectedSessionId !== "ALL") {
      const custom = sessions.find((s) => s.id === selectedSessionId);
      return {
        kind: "CUSTOM" as const,
        bannerTitle: `${(custom?.name || "SESSION").toUpperCase()} ATTENDANCE REGISTER`,
        sheetLabel: custom?.name || "Selected Session",
        filePrefix: "Session_Attendance_Register",
      };
    }
    return {
      kind: "COMBINED" as const,
      bannerTitle: "COLLEGE ATTENDANCE REGISTER",
      sheetLabel: "All Sessions (Combined)",
      filePrefix: "Attendance_Register",
    };
  }, [eveningSession, morningSession, selectedSessionId, sessions]);

  const visibleMonths = useMemo(() => {
    if (viewMode === "ANNUAL") return register.months;
    return register.months.filter((m) => m.monthIndex === selectedMonthIdx);
  }, [register.months, viewMode, selectedMonthIdx]);

  const refreshRegister = useCallback(
    async (
      nextYearId = selectedAcademicYearId,
      nextCalYear = calendarYear,
      nextSessionId = selectedSessionId
    ) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          studentId: student.id,
          calendarYear: String(nextCalYear),
        });
        if (nextYearId) qs.set("academicYearId", nextYearId);
        if (nextSessionId !== "ALL") qs.set("sessionId", nextSessionId);

        const res = await fetch(`${apiEndpoint}?${qs.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = await res.json();
          if (json.register) setRegister(json.register);
        }
      } finally {
        setLoading(false);
      }
    },
    [apiEndpoint, calendarYear, selectedAcademicYearId, selectedSessionId, student.id]
  );

  // Auto-sync live PostgreSQL attendance when returning to tab
  useEffect(() => {
    const onFocus = () => {
      void refreshRegister();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshRegister]);

  async function handleExportExcel() {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Attendance Register");

    ws.mergeCells("A1:AI1");
    ws.getCell("A1").value = `${collegeName} — ${activeSheetMeta.bannerTitle} (${register.calendarYear})`;
    ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF1B2A4A" } };

    ws.mergeCells("A2:R2");
    ws.getCell("A2").value = `STUDENT NAME: ${student.full_name}`;
    ws.mergeCells("S2:AI2");
    ws.getCell("S2").value = `BRANCH: ${student.department_name} (${student.department_code})`;

    ws.mergeCells("A3:R3");
    ws.getCell("A3").value = `YEAR: Year ${student.year} (Sem ${student.semester}) • Sec ${student.section}`;
    ws.mergeCells("S3:AI3");
    ws.getCell("S3").value = `ROLL NUMBER: ${student.roll_number}`;

    const headerRow = [
      "MONTH",
      ...Array.from({ length: 31 }, (_, i) => String(i + 1)),
      "TOTAL P",
      "TOTAL A",
      "%",
    ];
    const hdr = ws.addRow(headerRow);
    hdr.eachCell((cell) => {
      cell.font = { bold: true, size: 9, color: { argb: "FF1B2A4A" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE2E8F0" },
      };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = {
        top: { style: "thin", color: { argb: "FFCBD5E1" } },
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        left: { style: "thin", color: { argb: "FFCBD5E1" } },
        right: { style: "thin", color: { argb: "FFCBD5E1" } },
      };
    });

    for (const m of register.months) {
      const rowValues = [
        m.monthName,
        ...m.days.map((d) =>
          d.state === "P" ? "P" : d.state === "A" ? "A" : d.state === "HOLIDAY" ? "-" : ""
        ),
        m.totalP,
        m.totalA,
        `${m.percentage}%`,
      ];
      const r = ws.addRow(rowValues);
      r.eachCell((cell, colNum) => {
        cell.alignment = {
          horizontal: colNum === 1 ? "left" : "center",
          vertical: "middle",
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
        if (cell.value === "P") {
          cell.font = { bold: true, color: { argb: "FF15803D" } };
        } else if (cell.value === "A") {
          cell.font = { bold: true, color: { argb: "FFDC2626" } };
        }
      });
    }

    const summaryRow = ws.addRow([
      "Total / Annual Summary",
      ...Array.from({ length: 31 }, () => ""),
      register.annualP,
      register.annualA,
      `${register.annualPercentage}%`,
    ]);
    summaryRow.font = { bold: true, size: 10, color: { argb: "FF1B2A4A" } };

    ws.getColumn(1).width = 22;
    for (let c = 2; c <= 32; c++) ws.getColumn(c).width = 3.6;
    ws.getColumn(33).width = 9;
    ws.getColumn(34).width = 9;
    ws.getColumn(35).width = 8;

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSheetMeta.filePrefix}_${student.roll_number}_${register.calendarYear}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportPdf() {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

    // Dark blue title banner
    doc.setFillColor(27, 42, 74);
    doc.rect(10, 10, 277, 16, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(activeSheetMeta.bannerTitle, 14, 19);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text(
      `${collegeName} • ${activeSheetMeta.sheetLabel} • Year ${register.calendarYear}`,
      14,
      24
    );

    // Student info block
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.text(`STUDENT NAME: ${student.full_name}`, 12, 33);
    doc.text(`BRANCH: ${student.department_name} (${student.department_code})`, 155, 33);
    doc.text(
      `YEAR: Year ${student.year} (Sem ${student.semester}) • Sec ${student.section}`,
      12,
      39
    );
    doc.text(`ROLL NUMBER: ${student.roll_number}`, 155, 39);

    const head = [
      [
        "MONTH",
        ...Array.from({ length: 31 }, (_, i) => String(i + 1)),
        "TOTAL P",
        "TOTAL A",
        "%",
      ],
    ];

    const body = register.months.map((m) => [
      m.monthName,
      ...m.days.map((d) =>
        d.state === "P" ? "P" : d.state === "A" ? "A" : d.state === "HOLIDAY" ? "-" : ""
      ),
      String(m.totalP),
      String(m.totalA),
      `${m.percentage}%`,
    ]);

    body.push([
      "Total / Annual Summary",
      ...Array.from({ length: 31 }, () => ""),
      String(register.annualP),
      String(register.annualA),
      `${register.annualPercentage}%`,
    ]);

    autoTable(doc, {
      startY: 44,
      head,
      body,
      theme: "grid",
      styles: {
        fontSize: 6.5,
        cellPadding: 1.2,
        halign: "center",
        valign: "middle",
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [226, 232, 240],
        textColor: [27, 42, 74],
        fontStyle: "bold",
      },
      columnStyles: {
        0: { halign: "left", cellWidth: 24, fontStyle: "bold" },
        32: { cellWidth: 13, fontStyle: "bold" },
        33: { cellWidth: 13, fontStyle: "bold" },
        34: { cellWidth: 11, fontStyle: "bold" },
      },
      didParseCell: (data) => {
        if (data.section === "body") {
          const val = data.cell.raw;
          if (val === "P") {
            data.cell.styles.textColor = [21, 128, 61];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "A") {
            data.cell.styles.textColor = [220, 38, 38];
            data.cell.styles.fontStyle = "bold";
          }
          if (data.row.index === 12) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = "bold";
          }
        }
      },
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 185;
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Total Working Days: ${register.annualWorkingDays} | Annual Present: ${register.annualP} | Annual Absent: ${register.annualA} | Overall: ${register.annualPercentage}%`,
      12,
      finalY + 7
    );
    doc.text("P = Present | A = Absent | - = Holiday / Non-working", 285, finalY + 7, {
      align: "right",
    });

    doc.save(`${activeSheetMeta.filePrefix}_${student.roll_number}_${register.calendarYear}.pdf`);
  }

  function selectRegisterSheet(sid: string) {
    setSelectedSessionId(sid);
    void refreshRegister(selectedAcademicYearId, calendarYear, sid);
  }

  return (
    <div className="space-y-5">
      {/* Separate Morning & Evening Register Sheet Switcher (hidden during print) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap items-center gap-2 no-print shadow-xs">
        <button
          type="button"
          disabled={!morningSession}
          onClick={() => morningSession && selectRegisterSheet(morningSession.id)}
          className={`flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 ${
            activeSheetMeta.kind === "MORNING"
              ? "bg-[#1b2a4a] text-white shadow-xs"
              : "bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Sun className="w-4 h-4 text-amber-400 shrink-0" />
          Morning Attendance Register
        </button>
        <button
          type="button"
          disabled={!eveningSession}
          onClick={() => eveningSession && selectRegisterSheet(eveningSession.id)}
          className={`flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 ${
            activeSheetMeta.kind === "EVENING"
              ? "bg-[#1b2a4a] text-white shadow-xs"
              : "bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Sunset className="w-4 h-4 text-orange-400 shrink-0" />
          Evening Attendance Register
        </button>
        <button
          type="button"
          onClick={() => selectRegisterSheet("ALL")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
            activeSheetMeta.kind === "COMBINED"
              ? "bg-teal-700 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          Combined
        </button>
      </div>

      {/* Toolbar Controls (hidden during print) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedAcademicYearId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedAcademicYearId(id);
              const found = academicYears.find((y) => y.id === id);
              const nextYr = found ? Number(found.start_date.slice(0, 4)) : calendarYear;
              setCalendarYear(nextYr);
              void refreshRegister(id, nextYr, selectedSessionId);
            }}
            aria-label="Academic year"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {academicYears.map((ay) => (
              <option key={ay.id} value={ay.id}>
                Academic Year: {ay.label}
              </option>
            ))}
          </select>

          <select
            value={calendarYear}
            onChange={(e) => {
              const yr = Number(e.target.value);
              setCalendarYear(yr);
              void refreshRegister(selectedAcademicYearId, yr, selectedSessionId);
            }}
            aria-label="Calendar year"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {[calendarYear - 1, calendarYear, calendarYear + 1].map((yr) => (
              <option key={yr} value={yr}>
                Year {yr}
              </option>
            ))}
          </select>

          <select
            value={selectedSessionId}
            onChange={(e) => {
              const sid = e.target.value;
              setSelectedSessionId(sid);
              void refreshRegister(selectedAcademicYearId, calendarYear, sid);
            }}
            aria-label="Session filter"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="ALL">All Sessions (Combined)</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode("ANNUAL")}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                viewMode === "ANNUAL"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Annual View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("MONTHLY")}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                viewMode === "MONTHLY"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Monthly View
            </button>
          </div>

          {viewMode === "MONTHLY" && (
            <select
              value={selectedMonthIdx}
              onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              {register.months.map((m) => (
                <option key={m.monthIndex} value={m.monthIndex}>
                  {m.monthName}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshRegister()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2a4a] hover:bg-[#243861] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-300" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Download Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            Print
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* DIGITAL COLLEGE ATTENDANCE REGISTER (Matches Reference Sheet)       */}
      {/* =================================================================== */}
      <div className="bg-[#fdfcf9] rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-6 print:border-slate-400 print:p-3 print:rounded-none">
        {/* Reference Title Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-300">
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-wide text-[#9a5c47]">
              College Record &amp; Planner • {collegeName} • {activeSheetMeta.sheetLabel}
            </p>
            <div className="inline-block bg-[#1b2a4a] text-white px-4 py-2 rounded-lg print:rounded-xs">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-wide leading-tight">
                {activeSheetMeta.bannerTitle}
              </h2>
            </div>
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/amrita-sai-logo.webp"
            alt={`${collegeName} Logo`}
            className="hidden sm:block w-16 h-16 rounded-full object-contain shrink-0"
          />
        </div>

        {/* Reference Student Information Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2.5 py-4 text-xs sm:text-sm">
          <div className="flex items-baseline gap-2 border-b border-slate-400 pb-1">
            <span className="font-bold text-slate-800 uppercase shrink-0">STUDENT NAME:</span>
            <span className="font-semibold text-slate-900 truncate">
              {student.full_name}
            </span>
          </div>
          <div className="flex items-baseline gap-2 border-b border-slate-400 pb-1">
            <span className="font-bold text-slate-800 uppercase shrink-0">BRANCH:</span>
            <span className="font-semibold text-slate-900 truncate">
              {student.department_name} ({student.department_code})
            </span>
          </div>
          <div className="flex items-baseline gap-2 border-b border-slate-400 pb-1">
            <span className="font-bold text-slate-800 uppercase shrink-0">YEAR:</span>
            <span className="font-semibold text-slate-900">
              Year {student.year} • Sem {student.semester} • Sec {student.section} ({register.calendarYear})
            </span>
          </div>
          <div className="flex items-baseline gap-2 border-b border-slate-400 pb-1">
            <span className="font-bold text-slate-800 uppercase shrink-0">ROLL NUMBER:</span>
            <span className="font-mono font-bold text-slate-900">{student.roll_number}</span>
          </div>
        </div>

        {/* Reference 12x31 Attendance Grid */}
        <p className="md:hidden text-[11px] font-medium text-slate-500 pb-1.5 no-print">
          Swipe horizontally to view Days 1–31 →
        </p>
        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <table className="w-full border-collapse min-w-[980px] text-[11px]">
            <thead>
              <tr className="bg-[#dce4ef] text-[#1b2a4a] border border-slate-300">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-10 bg-[#dce4ef] border border-slate-300 px-3 py-1.5 text-left font-bold uppercase tracking-wider min-w-[138px]"
                >
                  MONTH
                </th>
                <th
                  colSpan={31}
                  className="border border-slate-300 py-1 text-center font-bold uppercase tracking-widest"
                >
                  DAYS ({register.calendarYear})
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase w-[58px]"
                >
                  TOTAL P
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase w-[58px]"
                >
                  TOTAL A
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-300 px-2 py-1.5 text-center font-bold uppercase w-[52px]"
                >
                  %
                </th>
              </tr>
              <tr className="bg-[#e8eef6] text-[#1b2a4a]">
                {Array.from({ length: 31 }, (_, i) => (
                  <th
                    key={i + 1}
                    className="border border-slate-300 py-1 text-center font-bold w-[24px]"
                  >
                    {i + 1}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {visibleMonths.map((month) => (
                <tr key={month.monthName} className="hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 bg-[#f2ded3] border border-slate-300 px-3 py-1.5 font-semibold text-slate-900">
                    {month.monthName}
                  </td>

                  {month.days.map((cell) => {
                    let cellClasses = "bg-[#eaedf0] text-transparent";
                    let symbol = "";
                    if (cell.state === "P") {
                      cellClasses = "bg-emerald-100/90 text-emerald-700 font-extrabold";
                      symbol = "P";
                    } else if (cell.state === "A") {
                      cellClasses = "bg-rose-100/90 text-rose-600 font-extrabold";
                      symbol = "A";
                    } else if (cell.state === "HOLIDAY") {
                      cellClasses = "bg-slate-200/90 text-slate-500 font-medium";
                      symbol = "–";
                    }

                    return (
                      <td
                        key={cell.day}
                        title={
                          cell.dateStr
                            ? `${cell.dateStr}${cell.title ? ` (${cell.title})` : ""}: ${cell.state}`
                            : "Non-applicable"
                        }
                        className={`border border-slate-300 text-center py-1.5 font-mono text-[11px] select-none ${cellClasses}`}
                      >
                        {symbol}
                      </td>
                    );
                  })}

                  <td className="border border-slate-300 bg-[#f1f4f8] text-center font-mono font-bold text-emerald-800 px-1.5">
                    {month.totalP}
                  </td>
                  <td className="border border-slate-300 bg-[#f1f4f8] text-center font-mono font-bold text-rose-700 px-1.5">
                    {month.totalA}
                  </td>
                  <td className="border border-slate-300 bg-[#f1f4f8] text-center font-mono font-bold text-slate-900 px-1.5">
                    {month.percentage}%
                  </td>
                </tr>
              ))}

              {/* Annual Summary Row */}
              <tr className="bg-[#f2ded3] font-bold text-slate-900 border-t-2 border-slate-400">
                <td className="sticky left-0 z-10 bg-[#f2ded3] border border-slate-300 px-3 py-2 text-xs">
                  Total / Annual Summary
                </td>
                <td
                  colSpan={31}
                  className="border border-slate-300 bg-[#f6f7f9] px-3 py-2 text-xs text-slate-700"
                >
                  Total Working Days (Finalized / Marked):{" "}
                  <span className="font-mono font-bold text-slate-900">
                    {register.annualWorkingDays}
                  </span>{" "}
                  • Annual Present:{" "}
                  <span className="font-mono font-bold text-emerald-700">
                    {register.annualP}
                  </span>{" "}
                  • Annual Absent:{" "}
                  <span className="font-mono font-bold text-rose-700">
                    {register.annualA}
                  </span>{" "}
                  • Overall Attendance:{" "}
                  <span className="font-mono font-bold text-[#1b2a4a]">
                    {register.annualPercentage}%
                  </span>
                </td>
                <td className="border border-slate-300 bg-[#e8eef6] text-center font-mono font-extrabold text-emerald-800 px-1.5">
                  {register.annualP}
                </td>
                <td className="border border-slate-300 bg-[#e8eef6] text-center font-mono font-extrabold text-rose-700 px-1.5">
                  {register.annualA}
                </td>
                <td className="border border-slate-300 bg-[#1b2a4a] text-center font-mono font-extrabold text-white px-1.5">
                  {register.annualPercentage}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer Legend */}
        <div className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-xs bg-emerald-100 border border-emerald-300 text-emerald-700 font-bold inline-flex items-center justify-center text-[10px]">
                P
              </span>
              Present
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-xs bg-rose-100 border border-rose-300 text-rose-600 font-bold inline-flex items-center justify-center text-[10px]">
                A
              </span>
              Absent (Finalized Working Day)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-xs bg-slate-200 border border-slate-300 text-slate-500 font-bold inline-flex items-center justify-center text-[10px]">
                –
              </span>
              Holiday / Non-working
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-xs bg-[#eaedf0] border border-slate-300 inline-block" />
              Future / Unfinalized
            </span>
          </div>
          <p className="font-semibold text-slate-800">P = Present | A = Absent</p>
        </div>
      </div>
    </div>
  );
}
