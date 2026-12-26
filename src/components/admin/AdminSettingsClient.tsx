"use client";

import { useState } from "react";
import { Settings, Save, Plus, CheckCircle2, Loader2, Upload } from "lucide-react";
import { convertImageFileToWebp } from "@/lib/utils/image-webp";
import type { CollegeSettings, Department } from "@/types/database";

const WEEKDAYS = [
  { idx: 0, label: "Sunday" },
  { idx: 1, label: "Monday" },
  { idx: 2, label: "Tuesday" },
  { idx: 3, label: "Wednesday" },
  { idx: 4, label: "Thursday" },
  { idx: 5, label: "Friday" },
  { idx: 6, label: "Saturday" },
];

export function AdminSettingsClient({
  initialSettings,
  initialDepartments,
}: {
  initialSettings: CollegeSettings | null;
  initialDepartments: Department[];
}) {
  const [form, setForm] = useState({
    college_name: initialSettings?.college_name ?? "Amrita Sai",
    college_short_name: initialSettings?.college_short_name ?? "Amrita Sai",
    college_address: initialSettings?.college_address ?? "Paritala, Vijayawada",
    logo_url: initialSettings?.logo_url ?? "/amrita-sai-logo.png",
    session_mode: initialSettings?.session_mode ?? ("SINGLE" as const),
    weekly_holidays: initialSettings?.weekly_holidays ?? [0],
  });

  const [departments, setDepartments] = useState<Department[]>(initialDepartments);
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const webpFile = await convertImageFileToWebp(file, 400, 0.85);
      const fd = new FormData();
      fd.append("file", webpFile);
      fd.append("folder", "branding");
      const res = await fetch("/api/upload/photo", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok && json.url) {
        setForm((prev) => ({ ...prev, logo_url: json.url }));
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setNotice("Institutional settings saved successfully.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAddDepartment(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_DEPARTMENT",
        code: deptCode,
        name: deptName,
      }),
    });
    const json = await res.json();
    if (res.ok && json.department) {
      setDepartments((prev) => [...prev, json.department]);
      setDeptCode("");
      setDeptName("");
      setNotice(`Department ${json.department.code} added.`);
    }
  }

  function toggleWeekday(dayIdx: number) {
    setForm((prev) => ({
      ...prev,
      weekly_holidays: prev.weekly_holidays.includes(dayIdx)
        ? prev.weekly_holidays.filter((d) => d !== dayIdx)
        : [...prev.weekly_holidays, dayIdx],
    }));
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Institutional Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure college branding for Student ID Cards &amp; Digital Registers, attendance
          session modes, weekly holidays, and academic departments.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          {notice}
        </div>
      )}

      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5"
      >
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-teal-700" />
          <h2 className="font-display font-bold text-base text-slate-900">
            College Branding &amp; Attendance Mode
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              College Name
            </label>
            <input
              type="text"
              required
              value={form.college_name}
              onChange={(e) => setForm({ ...form, college_name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Short Name / Code
            </label>
            <input
              type="text"
              required
              value={form.college_short_name}
              onChange={(e) => setForm({ ...form, college_short_name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Attendance Session Mode
            </label>
            <select
              value={form.session_mode}
              onChange={(e) =>
                setForm({
                  ...form,
                  session_mode: e.target.value as "SINGLE" | "MULTI",
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="SINGLE">Single Daily Attendance</option>
              <option value="MULTI">Multiple Sessions (Morning / Afternoon)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              College Logo (for ID Cards)
            </label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4 text-teal-700" />
                {uploading ? "Uploading..." : "Upload Logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
              {form.logo_url && (
                <span className="text-xs text-emerald-700 font-medium">Logo uploaded</span>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-600">
            Default Weekly Holidays (Excluded from Working Days)
          </label>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((w) => {
              const active = form.weekly_holidays.includes(w.idx);
              return (
                <button
                  key={w.idx}
                  type="button"
                  onClick={() => toggleWeekday(w.idx)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                    active
                      ? "bg-[#13294b] text-white border-[#13294b]"
                      : "bg-white text-slate-700 border-slate-300"
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold px-5 py-2.5 text-sm cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Settings
        </button>
      </form>

      {/* Department Management */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-900">
          Academic Departments / Branches
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {departments.map((d) => (
            <div
              key={d.id}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
            >
              <div>
                <span className="font-mono font-bold text-slate-900">{d.code}</span>
                <span className="text-slate-600 ml-2">{d.name}</span>
              </div>
              <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 font-bold">
                ACTIVE
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddDepartment} className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
          <input
            type="text"
            required
            placeholder="Code (e.g. EEE)"
            value={deptCode}
            onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
            className="w-32 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <input
            type="text"
            required
            placeholder="Full Department Name"
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-[#13294b] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Department
          </button>
        </form>
      </div>
    </div>
  );
}
