"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Edit3,
  CheckCircle2,
  XCircle,
  History,
  ScanLine,
  Loader2,
} from "lucide-react";
import type { AttendanceSession, Department } from "@/types/database";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatISTDateTime } from "@/lib/utils/ist-date";

interface AttendanceRow {
  id: string;
  student_id: string;
  attendance_date: string;
  session_id: string;
  status: "PRESENT" | "ABSENT";
  marked_at: string;
  source: string;
  student: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    year: number;
    section: string;
    department_id: string;
    department: { id: string; code: string; name: string } | null;
  } | null;
  session: { id: string; code: string; name: string } | null;
  scanner: { id: string; full_name: string; role: string } | null;
}

interface ActiveStudentLite {
  id: string;
  student_id: string;
  full_name: string;
  roll_number: string;
  year: number;
  section: string;
  department_id: string;
  department: { code: string; name: string } | null;
}

interface ScanLogRow {
  id: string;
  barcode_value: string;
  result: string;
  failure_reason: string | null;
  scanned_at: string;
  scan_source: string;
  student: { student_id: string; full_name: string; roll_number: string } | null;
  scanner: { full_name: string } | null;
}

interface AuditLogRow {
  id: string;
  attendance_date: string;
  previous_status: string | null;
  new_status: string;
  change_reason: string;
  created_at: string;
  student: { student_id: string; full_name: string; roll_number: string } | null;
  changer: { full_name: string } | null;
}

interface Props {
  initialDate: string;
  initialRecords: AttendanceRow[];
  initialScanLogs: ScanLogRow[];
  initialAuditLogs: AuditLogRow[];
  activeStudents: ActiveStudentLite[];
  departments: Department[];
  sessions: AttendanceSession[];
  canCorrect: boolean;
  scannerHref?: string | null;
}

export function AttendanceManagementClient({
  initialDate,
  initialRecords,
  initialScanLogs,
  initialAuditLogs,
  activeStudents,
  departments,
  sessions,
  canCorrect,
  scannerHref,
}: Props) {
  const [date, setDate] = useState(initialDate);
  const [records, setRecords] = useState<AttendanceRow[]>(initialRecords);
  const [scanLogs, setScanLogs] = useState<ScanLogRow[]>(initialScanLogs);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>(initialAuditLogs);
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState<"DAILY" | "UNMARKED" | "SCANS" | "AUDIT">("DAILY");
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 250);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [sectionFilter, setSectionFilter] = useState("");
  const [sessionFilter, setSessionFilter] = useState(
    sessions.find((s) => s.is_default)?.id ?? sessions[0]?.id ?? ""
  );
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Manual override modal state
  const [modalStudent, setModalStudent] = useState<{
    id: string;
    name: string;
    studentCode: string;
    currentStatus: string | null;
  } | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<"PRESENT" | "ABSENT">("PRESENT");
  const [overrideReason, setOverrideReason] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  async function refreshAttendance(targetDate = date) {
    setLoading(true);
    try {
      const res = await fetch(`/api/attendance?date=${encodeURIComponent(targetDate)}`);
      if (res.ok) {
        const json = await res.json();
        setRecords(json.records ?? []);
        setScanLogs(json.scanLogs ?? []);
        setAuditLogs(json.auditLogs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  const filteredRecords = useMemo(() => {
    const query = debouncedQ.trim().toLowerCase();
    return records.filter((r) => {
      if (sessionFilter && r.session_id !== sessionFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (deptFilter !== "ALL" && r.student?.department_id !== deptFilter) return false;
      if (yearFilter !== "ALL" && String(r.student?.year) !== yearFilter) return false;
      if (
        sectionFilter.trim() &&
        r.student?.section.toUpperCase() !== sectionFilter.trim().toUpperCase()
      ) {
        return false;
      }
      if (!query) return true;
      return (
        (r.student?.full_name.toLowerCase().includes(query) ?? false) ||
        (r.student?.student_id.toLowerCase().includes(query) ?? false) ||
        (r.student?.roll_number.toLowerCase().includes(query) ?? false)
      );
    });
  }, [records, sessionFilter, statusFilter, deptFilter, yearFilter, sectionFilter, debouncedQ]);

  const markedStudentIds = useMemo(() => {
    return new Set(
      records
        .filter((r) => !sessionFilter || r.session_id === sessionFilter)
        .map((r) => r.student_id)
    );
  }, [records, sessionFilter]);

  const unmarkedStudents = useMemo(() => {
    const query = debouncedQ.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (markedStudentIds.has(s.id)) return false;
      if (deptFilter !== "ALL" && s.department_id !== deptFilter) return false;
      if (yearFilter !== "ALL" && String(s.year) !== yearFilter) return false;
      if (
        sectionFilter.trim() &&
        s.section.toUpperCase() !== sectionFilter.trim().toUpperCase()
      ) {
        return false;
      }
      if (!query) return true;
      return (
        s.full_name.toLowerCase().includes(query) ||
        s.student_id.toLowerCase().includes(query) ||
        s.roll_number.toLowerCase().includes(query)
      );
    });
  }, [activeStudents, markedStudentIds, deptFilter, yearFilter, sectionFilter, debouncedQ]);

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!modalStudent || !sessionFilter) return;
    setSavingOverride(true);
    try {
      const res = await fetch("/api/attendance/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: modalStudent.id,
          attendance_date: date,
          session_id: sessionFilter,
          status: overrideStatus,
          reason: overrideReason,
        }),
      });
      if (res.ok) {
        setModalStudent(null);
        setOverrideReason("");
        await refreshAttendance(date);
      }
    } finally {
      setSavingOverride(false);
    }
  }

  async function exportExcel() {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Daily Attendance");
    ws.addRow([
      "Student Name",
      "Student ID",
      "Roll Number",
      "Department",
      "Year",
      "Section",
      "Date",
      "Time",
      "Status",
      "Session",
      "Marked By",
      "Source",
    ]);
    ws.getRow(1).font = { bold: true };
    filteredRecords.forEach((r) => {
      ws.addRow([
        r.student?.full_name ?? "—",
        r.student?.student_id ?? "—",
        r.student?.roll_number ?? "—",
        r.student?.department?.code ?? "—",
        r.student?.year ?? "",
        r.student?.section ?? "",
        r.attendance_date,
        formatISTDateTime(r.marked_at),
        r.status,
        r.session?.name ?? "—",
        r.scanner?.full_name ?? "System",
        r.source,
      ]);
    });
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Attendance_${date}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`Daily Attendance Report — ${date}`, 14, 15);
    autoTable(doc, {
      startY: 22,
      head: [
        ["Student Name", "ID", "Roll No", "Dept", "Yr/Sec", "Status", "Time", "Scanned By"],
      ],
      body: filteredRecords.map((r) => [
        r.student?.full_name ?? "—",
        r.student?.student_id ?? "—",
        r.student?.roll_number ?? "—",
        r.student?.department?.code ?? "—",
        `${r.student?.year ?? ""}-${r.student?.section ?? ""}`,
        r.status,
        formatISTDateTime(r.marked_at),
        r.scanner?.full_name ?? "System",
      ]),
    });
    doc.save(`Attendance_${date}.pdf`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Attendance Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live attendance logs, unmarked students, scan telemetry, and audited corrections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refreshAttendance(date)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Live Refresh
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-rose-700" />
            PDF
          </button>
          {scannerHref ? (
            <Link
              href={scannerHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white px-4 py-2 text-xs font-semibold"
            >
              <ScanLine className="w-3.5 h-3.5 text-teal-300" />
              Scan Barcode
            </Link>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        <input
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            void refreshAttendance(e.target.value);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={sessionFilter}
          onChange={(e) => setSessionFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code}
            </option>
          ))}
        </select>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="ALL">All Years</option>
          {[1, 2, 3, 4].map((y) => (
            <option key={y} value={String(y)}>
              Year {y}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value.toUpperCase())}
          placeholder="Section (e.g. A)"
          maxLength={6}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="PRESENT">PRESENT</option>
          <option value="ABSENT">ABSENT</option>
        </select>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name / Roll / ID..."
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "DAILY", label: `Marked Attendance (${filteredRecords.length})` },
          { key: "UNMARKED", label: `Not Yet Marked (${unmarkedStudents.length})` },
          { key: "SCANS", label: `Barcode Scan History (${scanLogs.length})` },
          { key: "AUDIT", label: `Audit Logs (${auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tab === t.key
                ? "bg-[#13294b] text-white"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "DAILY" && (
        <div className="md:hidden space-y-3">
          {filteredRecords.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No attendance records for the selected filters.
            </div>
          ) : (
            filteredRecords.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {r.student?.full_name ?? "Unknown"}
                    </p>
                    <p className="text-xs font-mono text-slate-500">
                      {r.student?.roll_number} • {r.student?.department?.code} Yr{" "}
                      {r.student?.year}-{r.student?.section}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      r.status === "PRESENT"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {r.attendance_date} • {formatISTDateTime(r.marked_at)} •{" "}
                  {r.scanner?.full_name ?? "System"}
                </p>
                {canCorrect && r.student && (
                  <button
                    type="button"
                    onClick={() => {
                      setModalStudent({
                        id: r.student!.id,
                        name: r.student!.full_name,
                        studentCode: r.student!.student_id,
                        currentStatus: r.status,
                      });
                      setOverrideStatus(r.status === "PRESENT" ? "ABSENT" : "PRESENT");
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Correct Attendance
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "UNMARKED" && (
        <div className="md:hidden space-y-3">
          {unmarkedStudents.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              All matching active students are marked for this session.
            </div>
          ) : (
            unmarkedStudents.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{s.full_name}</p>
                  <p className="text-xs font-mono text-slate-500 truncate">
                    {s.roll_number} • {s.department?.code} Yr {s.year}-{s.section}
                  </p>
                </div>
                {canCorrect && (
                  <button
                    type="button"
                    onClick={() => {
                      setModalStudent({
                        id: s.id,
                        name: s.full_name,
                        studentCode: s.student_id,
                        currentStatus: null,
                      });
                      setOverrideStatus("PRESENT");
                    }}
                    className="shrink-0 rounded-xl bg-[#13294b] text-white px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Mark
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      <div
        className={`bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden ${
          tab === "DAILY" || tab === "UNMARKED" ? "hidden md:block" : ""
        }`}
      >
        {tab === "DAILY" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">ID / Roll</th>
                  <th className="px-4 py-3">Dept / Class</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Scanned By</th>
                  {canCorrect && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={canCorrect ? 7 : 6} className="px-4 py-10 text-center text-slate-500">
                      No attendance records for the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {r.student?.full_name ?? "Unknown"}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {r.student?.student_id} • {r.student?.roll_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {r.student?.department?.code} • Yr {r.student?.year}-{r.student?.section}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.attendance_date} • {formatISTDateTime(r.marked_at)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            r.status === "PRESENT"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {r.status === "PRESENT" ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.scanner?.full_name ?? "System"} ({r.source})
                      </td>
                      {canCorrect && r.student && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setModalStudent({
                                id: r.student!.id,
                                name: r.student!.full_name,
                                studentCode: r.student!.student_id,
                                currentStatus: r.status,
                              });
                              setOverrideStatus(r.status === "PRESENT" ? "ABSENT" : "PRESENT");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Correct
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "UNMARKED" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">ID / Roll</th>
                  <th className="px-4 py-3">Dept / Class</th>
                  {canCorrect && <th className="px-4 py-3 text-right">Manual Mark</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unmarkedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={canCorrect ? 4 : 3} className="px-4 py-10 text-center text-slate-500">
                      All matching active students are marked for this session.
                    </td>
                  </tr>
                ) : (
                  unmarkedStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-semibold text-slate-900">{s.full_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {s.student_id} • {s.roll_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {s.department?.code} • Yr {s.year}-{s.section}
                      </td>
                      {canCorrect && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setModalStudent({
                                id: s.id,
                                name: s.full_name,
                                studentCode: s.student_id,
                                currentStatus: null,
                              });
                              setOverrideStatus("PRESENT");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#13294b] text-white px-3 py-1 text-xs font-semibold cursor-pointer"
                          >
                            Mark Manually
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "SCANS" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Timestamp (IST)</th>
                  <th className="px-4 py-3">Barcode / Input</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Scanned By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scanLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatISTDateTime(log.scanned_at)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{log.barcode_value}</td>
                    <td className="px-4 py-3 text-sm font-medium text-slate-800">
                      {log.student ? `${log.student.full_name} (${log.student.student_id})` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          log.result === "SUCCESS"
                            ? "bg-emerald-100 text-emerald-800"
                            : log.result === "DUPLICATE"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {log.result}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{log.scan_source}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.scanner?.full_name ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "AUDIT" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Change</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Changed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No manual attendance corrections logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatISTDateTime(a.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {a.student ? `${a.student.full_name} (${a.student.student_id})` : "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{a.attendance_date}</td>
                      <td className="px-4 py-3 text-xs font-mono">
                        {a.previous_status ?? "NONE"} → <strong>{a.new_status}</strong>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{a.change_reason}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {a.changer?.full_name ?? "Admin"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audited Manual Mark / Correction Modal */}
      {modalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveOverride}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-2">
              <History className="w-5 h-5 text-teal-700" />
              <h2 className="font-display font-bold text-lg text-slate-900">
                Audited Attendance Update
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Student: <strong>{modalStudent.name}</strong> ({modalStudent.studentCode}) on{" "}
              <span className="font-mono">{date}</span>
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                New Status
              </label>
              <select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value as "PRESENT" | "ABSENT")}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="PRESENT">PRESENT</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Audit Reason (Required)
              </label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g., Barcode card unreadable; physically verified by department head"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalStudent(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOverride}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                {savingOverride && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save &amp; Log Audit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
