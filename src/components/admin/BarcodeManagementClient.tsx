"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import JsBarcode from "jsbarcode";
import {
  Search,
  Download,
  RefreshCw,
  QrCode,
  ExternalLink,
  FolderOpen,
  Bus,
  ArrowLeft,
  Printer,
  FileSpreadsheet,
  FileCode2,
  MapPin,
} from "lucide-react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Code128Barcode, downloadBarcodePng } from "@/components/barcode/Code128Barcode";
import { ROSTER_BUS_ROUTES } from "@/lib/utils/geo";

export interface BarcodeItem {
  id: string;
  student_id: string;
  barcode_value: string;
  barcode_format: string;
  status: "ACTIVE" | "REVOKED";
  created_at: string;
  bus_number: number | null;
  bus_route: string | null;
  bus_stop: string | null;
  student: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    year: number;
    section: string;
    status: string;
    department: { code: string; name: string } | null;
  } | null;
}

interface BusBarcodeGroup {
  key: string;
  busNumber: number | null;
  label: string;
  items: BarcodeItem[];
}

function getBusFolderLabel(
  busNumber: number | null,
  busRoute?: string | null
): string {
  if (!busNumber) return "Unassigned / General";
  if (ROSTER_BUS_ROUTES[busNumber]) return ROSTER_BUS_ROUTES[busNumber];
  if (busRoute && /^Bus\s+\d+/i.test(busRoute.trim())) return busRoute.trim();
  return busRoute ? `Bus ${busNumber} — ${busRoute}` : `Bus ${busNumber}`;
}

function sanitizeFilename(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function csvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadBusCsvFile(group: BusBarcodeGroup) {
  const headers = [
    "Bus",
    "Roll Number",
    "Student ID",
    "Full Name",
    "Department",
    "Year-Section",
    "Stop Name",
    "Barcode Value",
    "Status",
  ];
  const lines = [headers.map(csvCell).join(",")];
  for (const item of group.items) {
    lines.push(
      [
        group.label,
        item.student?.roll_number || "",
        item.student?.student_id || "",
        item.student?.full_name || "Unknown Student",
        item.student?.department?.code || "",
        item.student ? `Yr ${item.student.year}-${item.student.section}` : "",
        item.bus_stop || "",
        item.barcode_value,
        item.status,
      ]
        .map(csvCell)
        .join(",")
    );
  }
  const blob = new Blob([lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(group.label)}_Barcodes.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadBusHtmlBarcodeSheet(group: BusBarcodeGroup) {
  const serializer = new XMLSerializer();
  const cardsHtml = group.items
    .map((item) => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      try {
        JsBarcode(svg, item.barcode_value, {
          format: "CODE128",
          lineColor: "#0f172a",
          background: "#ffffff",
          width: 1.8,
          height: 52,
          displayValue: true,
          font: "monospace",
          fontSize: 12,
          textMargin: 5,
          margin: 8,
        });
      } catch {
        // Skip invalid payload
      }
      const svgMarkup = serializer.serializeToString(svg);
      const name = escapeHtml(item.student?.full_name || "Unknown Student");
      const roll = escapeHtml(
        item.student?.roll_number || item.student?.student_id || ""
      );
      const meta = escapeHtml(
        item.student
          ? `${item.student.department?.code || ""} • Yr ${item.student.year}-${item.student.section}`
          : ""
      );
      const stop = item.bus_stop ? `<div>Stop: ${escapeHtml(item.bus_stop)}</div>` : "";
      return `
        <div class="card">
          <div class="name">${name}</div>
          <div class="meta">${roll}${meta ? ` • ${meta}` : ""}</div>
          ${stop ? `<div class="stop">${stop}</div>` : ""}
          <div class="barcode">${svgMarkup}</div>
        </div>
      `;
    })
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(group.label)} — Student Barcodes</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; color: #0f172a; background: #fff; }
    .header { border-bottom: 2px solid #13294b; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .title { font-size: 20px; font-weight: 800; color: #13294b; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; break-inside: avoid; text-align: center; }
    .name { font-weight: 700; font-size: 13px; }
    .meta { font-size: 11px; color: #475569; font-family: monospace; margin-top: 2px; }
    .stop { font-size: 11px; color: #0f766e; font-weight: 600; margin-top: 2px; }
    .barcode { margin-top: 8px; display: flex; justify-content: center; }
    .barcode svg { max-width: 100%; height: auto; }
    @media print { body { margin: 10px; } .grid { grid-template-columns: repeat(3, 1fr); gap: 10px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Amrita Sai Institute of Science &amp; Technology</h1>
      <div class="sub">${escapeHtml(group.label)} • Official Student Bus Boarding Barcodes (${group.items.length} students)</div>
    </div>
    <div class="sub">Generated ${new Date().toLocaleDateString()}</div>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(group.label)}_Barcodes.html`;
  a.click();
  URL.revokeObjectURL(url);
}

export function BarcodeManagementClient({
  initialBarcodes,
}: {
  initialBarcodes: BarcodeItem[];
}) {
  const [barcodes, setBarcodes] = useState(initialBarcodes);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 250);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "REVOKED">(
    "ACTIVE"
  );
  const [selectedBusKey, setSelectedBusKey] = useState<string>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);

  const statusFiltered = useMemo(() => {
    return barcodes.filter((b) => {
      if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
      const query = debouncedQ.trim().toLowerCase();
      if (!query) return true;
      return (
        b.barcode_value.toLowerCase().includes(query) ||
        (b.student?.full_name.toLowerCase().includes(query) ?? false) ||
        (b.student?.student_id.toLowerCase().includes(query) ?? false) ||
        (b.student?.roll_number.toLowerCase().includes(query) ?? false) ||
        (b.bus_stop?.toLowerCase().includes(query) ?? false) ||
        (b.bus_route?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [barcodes, debouncedQ, statusFilter]);

  const busGroups = useMemo<BusBarcodeGroup[]>(() => {
    const map = new Map<string, BusBarcodeGroup>();
    for (const item of statusFiltered) {
      const key = item.bus_number ? String(item.bus_number) : "UNASSIGNED";
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          key,
          busNumber: item.bus_number,
          label: getBusFolderLabel(item.bus_number, item.bus_route),
          items: [item],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.busNumber === null && b.busNumber === null) return 0;
      if (a.busNumber === null) return 1;
      if (b.busNumber === null) return -1;
      return a.busNumber - b.busNumber;
    });
  }, [statusFiltered]);

  const activeGroup = useMemo(() => {
    if (selectedBusKey === "ALL") return null;
    return busGroups.find((g) => g.key === selectedBusKey) ?? null;
  }, [busGroups, selectedBusKey]);

  const hasSearchQuery = debouncedQ.trim().length > 0;

  async function regenerate(studentUuid: string) {
    setBusyId(studentUuid);
    try {
      const res = await fetch("/api/barcodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: studentUuid }),
      });
      if (res.ok) {
        const refreshed = await fetch("/api/barcodes?limit=2000");
        if (refreshed.ok) {
          const json = await refreshed.json();
          setBarcodes(json.barcodes ?? []);
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  function renderBarcodeCards(items: BarcodeItem[]) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map((b) => (
          <div
            key={b.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 flex flex-col justify-between break-inside-avoid"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display font-bold text-base text-slate-900 truncate">
                  {b.student?.full_name || "Unknown Student"}
                </p>
                <p className="text-xs text-slate-500 font-mono">
                  {b.student?.student_id} • {b.student?.department?.code} Yr{" "}
                  {b.student?.year}-{b.student?.section}
                </p>
                {b.bus_stop && (
                  <p className="text-[11px] font-medium text-teal-800 mt-1 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                    Stop: {b.bus_stop}
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  b.status === "ACTIVE"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {b.status}
              </span>
            </div>

            <div className="border border-slate-100 rounded-xl bg-slate-50 p-2 flex flex-col items-center">
              <Code128Barcode value={b.barcode_value} height={46} width={1.6} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 no-print">
              <button
                type="button"
                onClick={() =>
                  downloadBarcodePng(
                    b.barcode_value,
                    `Barcode_${b.student?.student_id || b.barcode_value}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                PNG
              </button>

              <div className="flex items-center gap-2">
                {b.student && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === b.student.id}
                      onClick={() => regenerate(b.student!.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          busyId === b.student.id ? "animate-spin" : ""
                        }`}
                      />
                      Rotate
                    </button>
                    <Link
                      href={`/admin/students/${b.student.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#13294b] text-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5 text-teal-300" />
                      ID Card
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Barcode Management — Individual Bus Files
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Student Code 128 barcodes organized into separate downloadable and printable
            files by college bus.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-teal-50 border border-teal-200 text-teal-900 px-3 py-1">
            {busGroups.length} Bus {busGroups.length === 1 ? "File" : "Files"}
          </span>
          <span className="rounded-full bg-slate-100 border border-slate-200 text-slate-700 px-3 py-1">
            {statusFiltered.length} Barcodes
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search barcode token, student name, ID, roll number, or bus stop..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Select Bus Barcode File"
          value={selectedBusKey}
          onChange={(e) => setSelectedBusKey(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white font-semibold text-slate-800"
        >
          <option value="ALL">All Bus Files ({busGroups.length})</option>
          {busGroups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.label} ({g.items.length})
            </option>
          ))}
        </select>
        <select
          aria-label="Barcode Status Filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
        >
          <option value="ACTIVE">Active Barcodes</option>
          <option value="REVOKED">Revoked Barcodes</option>
          <option value="ALL">All Barcodes</option>
        </select>
      </div>

      {busGroups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <QrCode className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="font-semibold text-slate-800">No matching barcodes found</p>
          <p className="text-xs text-slate-500">
            Adjust your search filter or register a student to auto-generate a Code 128
            barcode.
          </p>
        </div>
      ) : activeGroup ? (
        /* Individual Opened Bus File View */
        <div className="space-y-4">
          <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
            <h2 className="font-display font-bold text-xl text-slate-900">
              Amrita Sai Institute of Science &amp; Technology — {activeGroup.label} Barcodes
            </h2>
            <p className="text-xs text-slate-600">
              Official Bus Boarding Barcode File • {activeGroup.items.length} students
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedBusKey("ALL")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All Bus Files
              </button>
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                  <Bus className="w-5 h-5 text-teal-700" />
                  {activeGroup.label}
                </h2>
                <p className="text-xs text-slate-500">
                  {activeGroup.items.length} student{" "}
                  {activeGroup.items.length === 1 ? "barcode" : "barcodes"} in this bus file
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadBusHtmlBarcodeSheet(activeGroup)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 text-teal-300" />
                Download Bus Barcode File
              </button>
              <button
                type="button"
                onClick={() => downloadBusCsvFile(activeGroup)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>

          {renderBarcodeCards(activeGroup.items)}
        </div>
      ) : hasSearchQuery ? (
        /* Search Results Grouped Strictly by Individual Bus */
        <div className="space-y-6">
          {busGroups.map((group) => (
            <div key={group.key} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 no-print">
                <div className="flex items-center gap-2.5">
                  <FolderOpen className="w-4 h-4 text-teal-700" />
                  <h2 className="font-display font-bold text-base text-slate-900">
                    {group.label}
                  </h2>
                  <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-bold text-teal-900">
                    {group.items.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadBusHtmlBarcodeSheet(group)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-700" />
                    Bus File
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBusKey(group.key)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#13294b] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Open Folder
                  </button>
                </div>
              </div>
              {renderBarcodeCards(group.items)}
            </div>
          ))}
        </div>
      ) : (
        /* Separate Bus Folders / Files Directory */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {busGroups.map((group) => (
            <div
              key={group.key}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-teal-400 transition-colors flex flex-col justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => setSelectedBusKey(group.key)}
                className="text-left space-y-2 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#13294b] group-hover:border-[#13294b] transition-colors">
                      <FolderOpen className="w-5 h-5 text-teal-700 group-hover:text-teal-300 transition-colors" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-base text-slate-900 truncate group-hover:text-teal-800">
                        {group.label}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {group.items.length} student{" "}
                        {group.items.length === 1 ? "barcode" : "barcodes"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 text-slate-800 font-mono font-bold text-xs px-2.5 py-1">
                    {group.items.length}
                  </span>
                </div>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedBusKey(group.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#13294b] hover:bg-[#1e3a5f] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-teal-300" />
                  Open Bus File
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadBusHtmlBarcodeSheet(group)}
                    title="Download printable barcode file for this bus"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-700" />
                    File
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBusCsvFile(group)}
                    title="Export CSV for this bus"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                    CSV
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
