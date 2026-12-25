"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, Download, RefreshCw, QrCode, ExternalLink } from "lucide-react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Code128Barcode, downloadBarcodePng } from "@/components/barcode/Code128Barcode";

interface BarcodeItem {
  id: string;
  student_id: string;
  barcode_value: string;
  barcode_format: string;
  status: "ACTIVE" | "REVOKED";
  created_at: string;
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

export function BarcodeManagementClient({ initialBarcodes }: { initialBarcodes: BarcodeItem[] }) {
  const [barcodes, setBarcodes] = useState(initialBarcodes);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 250);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "REVOKED">("ACTIVE");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = barcodes.filter((b) => {
    if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
    const query = debouncedQ.trim().toLowerCase();
    if (!query) return true;
    return (
      b.barcode_value.toLowerCase().includes(query) ||
      (b.student?.full_name.toLowerCase().includes(query) ?? false) ||
      (b.student?.student_id.toLowerCase().includes(query) ?? false) ||
      (b.student?.roll_number.toLowerCase().includes(query) ?? false)
    );
  });

  async function regenerate(studentUuid: string) {
    setBusyId(studentUuid);
    try {
      const res = await fetch("/api/barcodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: studentUuid }),
      });
      if (res.ok) {
        const refreshed = await fetch("/api/barcodes?limit=100");
        if (refreshed.ok) {
          const json = await refreshed.json();
          setBarcodes(json.barcodes ?? []);
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Barcode Management
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Registry of all automatically issued Code 128 student identifiers.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search barcode token, student name, ID or roll number..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
        >
          <option value="ACTIVE">Active Barcodes</option>
          <option value="REVOKED">Revoked Barcodes</option>
          <option value="ALL">All Barcodes</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <QrCode className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="font-semibold text-slate-800">No matching barcodes found</p>
            <p className="text-xs text-slate-500">
              Adjust your search filter or register a new student to auto-generate a Code 128
              barcode.
            </p>
          </div>
        ) : (
          filtered.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-bold text-base text-slate-900 truncate">
                    {b.student?.full_name || "Unknown Student"}
                  </p>
                  <p className="text-xs text-slate-500 font-mono">
                    {b.student?.student_id} • {b.student?.department?.code} Yr {b.student?.year}-
                    {b.student?.section}
                  </p>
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

              <div className="flex items-center justify-between gap-2 pt-1">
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
          ))
        )}
      </div>
    </div>
  );
}
