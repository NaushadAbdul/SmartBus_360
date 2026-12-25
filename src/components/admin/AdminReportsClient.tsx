"use client";

import { useState } from "react";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  FileSpreadsheet,
  FileText,
  AlertTriangle,
  Building2,
  BarChart3,
  RefreshCw,
} from "lucide-react";
import type { Department } from "@/types/database";

interface ReportsPayload {
  year: number;
  threshold: number;
  departments: Department[];
  deptSummary: {
    code: string;
    name: string;
    studentCount: number;
    present: number;
    absent: number;
    percentage: number;
  }[];
  yearSummary: {
    year: number;
    studentCount: number;
    present: number;
    absent: number;
    percentage: number;
  }[];
  sectionSummary: {
    label: string;
    studentCount: number;
    present: number;
    absent: number;
    percentage: number;
  }[];
  monthlySummary: {
    month: string;
    present: number;
    absent: number;
    percentage: number;
  }[];
  lowAttendance: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    department_code: string;
    year: number;
    section: string;
    present: number;
    absent: number;
    working: number;
    percentage: number;
  }[];
  studentSummaries: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    department_code: string;
    year: number;
    section: string;
    present: number;
    absent: number;
    working: number;
    percentage: number;
  }[];
}

export function AdminReportsClient({ initialData }: { initialData: ReportsPayload }) {
  const [data, setData] = useState<ReportsPayload>(initialData);
  const [year, setYear] = useState(initialData.year);
  const [deptId, setDeptId] = useState("");
  const [classYear, setClassYear] = useState("");
  const [threshold, setThreshold] = useState(initialData.threshold);
  const [loading, setLoading] = useState(false);

  async function applyFilters(
    nextYear = year,
    nextDept = deptId,
    nextClassYear = classYear,
    nextThreshold = threshold
  ) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        year: String(nextYear),
        threshold: String(nextThreshold),
      });
      if (nextDept) qs.set("department_id", nextDept);
      if (nextClassYear) qs.set("class_year", nextClassYear);
      const res = await fetch(`/api/reports?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }

  function exportPdf() {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`College Attendance Analytics Report (${data.year})`, 14, 16);

    autoTable(doc, {
      startY: 22,
      head: [["Department", "Students", "Present Days", "Absent Days", "Attendance %"]],
      body: data.deptSummary.map((d) => [
        `${d.code} — ${d.name}`,
        d.studentCount,
        d.present,
        d.absent,
        `${d.percentage}%`,
      ]),
    });

    const y2 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 80;
    doc.setFontSize(11);
    doc.text(`Low-Attendance Students (< ${data.threshold}%)`, 14, y2 + 10);

    autoTable(doc, {
      startY: y2 + 14,
      head: [["Name", "ID", "Roll No", "Dept", "Present", "Absent", "%"]],
      body: data.lowAttendance.map((s) => [
        s.full_name,
        s.student_id,
        s.roll_number,
        s.department_code,
        s.present,
        s.absent,
        `${s.percentage}%`,
      ]),
    });

    doc.save(`College_Attendance_Report_${data.year}.pdf`);
  }

  async function exportExcel() {
    const wb = new ExcelJS.Workbook();
    const wsDept = wb.addWorksheet("Department Summary");
    wsDept.addRow(["Code", "Department", "Active Students", "Present", "Absent", "%"]);
    data.deptSummary.forEach((d) =>
      wsDept.addRow([d.code, d.name, d.studentCount, d.present, d.absent, `${d.percentage}%`])
    );

    const wsMonthly = wb.addWorksheet("Monthly Summary");
    wsMonthly.addRow(["Month", "Present", "Absent", "%"]);
    data.monthlySummary.forEach((m) =>
      wsMonthly.addRow([m.month, m.present, m.absent, `${m.percentage}%`])
    );

    const wsLow = wb.addWorksheet("Low Attendance");
    wsLow.addRow(["Name", "Student ID", "Roll Number", "Dept", "Year", "Section", "Present", "Absent", "%"]);
    data.lowAttendance.forEach((s) =>
      wsLow.addRow([
        s.full_name,
        s.student_id,
        s.roll_number,
        s.department_code,
        s.year,
        s.section,
        s.present,
        s.absent,
        `${s.percentage}%`,
      ])
    );

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `College_Attendance_Report_${data.year}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Reports &amp; Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Department, year, section, monthly, annual, and low-attendance analytics from live
            PostgreSQL records.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-teal-300" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => void exportExcel()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select
          value={year}
          onChange={(e) => {
            const v = Number(e.target.value);
            setYear(v);
            void applyFilters(v, deptId, classYear, threshold);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          {[year - 1, year, year + 1].map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>

        <select
          value={deptId}
          onChange={(e) => {
            const v = e.target.value;
            setDeptId(v);
            void applyFilters(year, v, classYear, threshold);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Departments</option>
          {data.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          value={classYear}
          onChange={(e) => {
            const v = e.target.value;
            setClassYear(v);
            void applyFilters(year, deptId, v, threshold);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Student Years</option>
          {[1, 2, 3, 4].map((y) => (
            <option key={y} value={String(y)}>
              Year {y}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={10}
            max={100}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            aria-label="Low attendance threshold percentage"
          />
          <button
            type="button"
            onClick={() => void applyFilters()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 text-white px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Apply (&lt;{threshold}%)
          </button>
        </div>
      </div>

      {/* Dept & Monthly Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-700" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Department-wise Attendance
            </h2>
          </div>
          <div className="space-y-3">
            {data.deptSummary.map((d) => (
              <div key={d.code} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {d.code} ({d.studentCount} students)
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {d.percentage}% ({d.present}P / {d.absent}A)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#13294b] rounded-full"
                    style={{ width: `${Math.min(100, d.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-700" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Monthly Attendance Summary
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {data.monthlySummary.map((m) => (
              <div key={m.month} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-slate-800">{m.month.slice(0, 3)}</span>
                  <span className="font-mono font-bold text-[#13294b]">{m.percentage}%</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-1">
                  {m.present}P • {m.absent}A
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Low Attendance Alert List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600" />
          <h2 className="font-display font-bold text-base text-slate-900">
            Low-Attendance Student List (&lt; {data.threshold}%)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">ID / Roll</th>
                <th className="px-4 py-3">Dept / Class</th>
                <th className="px-4 py-3">Present</th>
                <th className="px-4 py-3">Absent</th>
                <th className="px-4 py-3">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.lowAttendance.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No students fall below {data.threshold}% attendance for finalized working
                    days.
                  </td>
                </tr>
              ) : (
                data.lowAttendance.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{s.full_name}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {s.student_id} • {s.roll_number}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {s.department_code} Yr {s.year}-{s.section}
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-700 font-bold">{s.present}</td>
                    <td className="px-4 py-3 font-mono text-rose-700 font-bold">{s.absent}</td>
                    <td className="px-4 py-3 font-mono font-extrabold text-rose-700">
                      {s.percentage}%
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
