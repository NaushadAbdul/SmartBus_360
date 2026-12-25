"use client";

import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Download, FileSpreadsheet, BarChart3 } from "lucide-react";
import type { CollegeAttendanceRegisterData } from "@/lib/attendance/register-engine";

interface Props {
  collegeName: string;
  student: {
    student_id: string;
    full_name: string;
    roll_number: string;
    department_name: string;
    year: number;
    section: string;
  };
  register: CollegeAttendanceRegisterData;
}

export function StudentReportsClient({ collegeName, student, register }: Props) {
  function exportPdf() {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`${collegeName} — Individual Attendance Report`, 14, 16);
    doc.setFontSize(10);
    doc.text(
      `Student: ${student.full_name} (${student.student_id}) | Roll: ${student.roll_number}`,
      14,
      24
    );
    doc.text(
      `Branch: ${student.department_name} | Year ${student.year} - Sec ${student.section}`,
      14,
      30
    );

    autoTable(doc, {
      startY: 36,
      head: [["Month", "Working Days", "Present", "Absent", "Attendance %"]],
      body: [
        ...register.months.map((m) => [
          m.monthName,
          m.totalWorkingDays,
          m.totalP,
          m.totalA,
          `${m.percentage}%`,
        ]),
        [
          "Annual Summary",
          register.annualWorkingDays,
          register.annualP,
          register.annualA,
          `${register.annualPercentage}%`,
        ],
      ],
    });
    doc.save(`Student_Report_${student.roll_number}_${register.calendarYear}.pdf`);
  }

  async function exportExcel() {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Monthly Summary");
    ws.addRow([`${collegeName} — Individual Attendance Report (${register.calendarYear})`]);
    ws.addRow([`Name: ${student.full_name}`, `Roll No: ${student.roll_number}`]);
    ws.addRow([]);
    ws.addRow(["Month", "Working Days", "Present", "Absent", "Attendance %"]);
    register.months.forEach((m) =>
      ws.addRow([m.monthName, m.totalWorkingDays, m.totalP, m.totalA, `${m.percentage}%`])
    );
    ws.addRow([
      "Annual Summary",
      register.annualWorkingDays,
      register.annualP,
      register.annualA,
      `${register.annualPercentage}%`,
    ]);

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Student_Report_${student.roll_number}_${register.calendarYear}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            My Attendance Reports
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Monthly &amp; annual attendance analytics for {register.calendarYear}.
          </p>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-300" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => void exportExcel()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Download Excel
          </button>
        </div>
      </div>

      {/* Monthly Bar Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-teal-700" />
          <h2 className="font-display font-bold text-base text-slate-900">
            Monthly Attendance Percentage
          </h2>
        </div>
        <div className="space-y-3">
          {register.months.map((m) => (
            <div key={m.monthName} className="grid grid-cols-12 items-center gap-3 text-xs">
              <span className="col-span-3 sm:col-span-2 font-semibold text-slate-800">
                {m.monthName}
              </span>
              <div className="col-span-6 sm:col-span-8 h-3 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: `${Math.min(100, m.percentage)}%` }}
                />
              </div>
              <span className="col-span-3 sm:col-span-2 text-right font-mono font-bold text-slate-900">
                {m.percentage}% ({m.totalP}/{m.totalWorkingDays})
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
