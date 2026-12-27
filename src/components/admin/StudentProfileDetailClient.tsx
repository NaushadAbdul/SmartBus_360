"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  Phone,
  RefreshCw,
  Table2,
  User,
  Edit3,
  Save,
  Loader2,
  Smartphone,
} from "lucide-react";
import { StudentIdCard } from "@/components/barcode/StudentIdCard";
import type { CollegeSettings, Department, Student } from "@/types/database";

interface Props {
  initialStudent: Student;
  departments: Department[];
  collegeSettings: CollegeSettings | null;
  justCreated: boolean;
}

export function StudentProfileDetailClient({
  initialStudent,
  departments,
  collegeSettings,
  justCreated,
}: Props) {
  const [student, setStudent] = useState<Student>(initialStudent);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [unlockingDevice, setUnlockingDevice] = useState(false);
  const [message, setMessage] = useState<string | null>(
    justCreated
      ? "Student registered successfully and Code 128 barcode generated automatically."
      : null
  );

  const [editForm, setEditForm] = useState({
    full_name: student.full_name,
    phone: student.phone,
    department_id: student.department_id,
    year: student.year,
    semester: student.semester,
    section: student.section,
    status: student.status,
  });

  const activeBarcode = student.barcodes?.find((b) => b.status === "ACTIVE") ?? null;

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/students/${student.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (res.ok) {
        setStudent(json.student);
        setEditing(false);
        setMessage("Student profile updated.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateBarcode() {
    setRegenerating(true);
    try {
      const res = await fetch("/api/barcodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: student.id }),
      });
      const json = await res.json();
      if (res.ok && json.barcode) {
        setStudent((prev) => ({
          ...prev,
          barcodes: [
            json.barcode,
            ...(prev.barcodes ?? []).map((b) => ({ ...b, status: "REVOKED" as const })),
          ],
        }));
        setMessage("New Code 128 barcode generated. Previous barcode revoked.");
      }
    } finally {
      setRegenerating(false);
    }
  }

  async function handleUnlockDevice() {
    setUnlockingDevice(true);
    try {
      const res = await fetch(`/api/students/${student.id}`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      setMessage(
        res.ok
          ? json.message || "Student device lock cleared."
          : json.error || "Could not unlock student device."
      );
    } finally {
      setUnlockingDevice(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <Link
            href="/admin/students"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Student Management
          </Link>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            {student.full_name}
          </h1>
          <p className="text-sm text-slate-500 font-mono">
            {student.student_id !== student.roll_number
              ? `${student.student_id} • Roll ${student.roll_number}`
              : `Roll ${student.roll_number}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href={`/admin/attendance/register?studentId=${student.id}`}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800"
          >
            <Table2 className="w-4 h-4 text-teal-700" />
            View Attendance Register
          </Link>
          <button
            type="button"
            disabled={unlockingDevice}
            onClick={handleUnlockDevice}
            title="Clear active single-device login lock so the student can log in on a new phone"
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-900 cursor-pointer disabled:opacity-60"
          >
            {unlockingDevice ? (
              <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
            ) : (
              <Smartphone className="w-4 h-4 text-amber-700" />
            )}
            Unlock Device
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            <Edit3 className="w-4 h-4 text-teal-300" />
            {editing ? "Close Edit" : "Edit Profile"}
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2.5 no-print">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Side-by-side Profile + Generated Barcode */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Profile Card */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6 no-print">
          <div className="flex items-start gap-4">
            <div className="w-24 h-28 rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
              {student.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={student.photo_url}
                  alt={student.full_name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-10 h-10 text-slate-400" />
              )}
            </div>
            <div className="space-y-1.5">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  student.status === "ACTIVE"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {student.status}
              </span>
              <h2 className="font-display font-bold text-xl text-slate-900">
                {student.full_name}
              </h2>
              <p className="text-sm text-slate-600">
                {student.department?.code} — {student.department?.name}
              </p>
              <p className="text-xs text-slate-500">
                Year {student.year} • Semester {student.semester} • Section {student.section}
              </p>
            </div>
          </div>

          {editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-4 pt-4 border-t border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.full_name}
                    onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Department
                  </label>
                  <select
                    value={editForm.department_id}
                    onChange={(e) =>
                      setEditForm({ ...editForm, department_id: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        status: e.target.value as Student["status"],
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="GRADUATED">GRADUATED</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Year</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={editForm.year}
                    onChange={(e) => setEditForm({ ...editForm, year: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Section</label>
                  <input
                    type="text"
                    value={editForm.section}
                    onChange={(e) =>
                      setEditForm({ ...editForm, section: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold px-4 py-2 text-sm cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
              <div>
                <p className="text-xs text-slate-500">Student ID</p>
                <p className="font-mono font-semibold text-slate-900">{student.student_id}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Roll Number</p>
                <p className="font-mono font-semibold text-slate-900">{student.roll_number}</p>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-500">Email</p>
                  <p className="text-slate-800">{student.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-500">Phone</p>
                  <p className="text-slate-800">{student.phone}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Academic Year</p>
                <p className="font-medium text-slate-900">
                  {student.academic_year?.label ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Admission Year</p>
                <p className="font-medium text-slate-900">{student.admission_year}</p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Auto-Generated Code 128 Barcode & Printable ID Card */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between no-print">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                Assigned Code 128 Barcode &amp; ID Card
              </h2>
              <p className="text-xs text-slate-500">
                Encodes only the opaque identifier — zero PII embedded
              </p>
            </div>
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerateBarcode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? "animate-spin" : ""}`} />
              Regenerate
            </button>
          </div>

          {activeBarcode ? (
            <StudentIdCard
              collegeName={collegeSettings?.college_name || "Amrita Sai"}
              collegeShortName={collegeSettings?.college_short_name || "Amrita Sai"}
              collegeLogoUrl={collegeSettings?.logo_url || "/amrita-sai-logo.png"}
              student={{
                student_id: student.student_id,
                full_name: student.full_name,
                roll_number: student.roll_number,
                photo_url: student.photo_url,
                year: student.year,
                section: student.section,
                department_code: student.department?.code ?? "DEPT",
                department_name: student.department?.name ?? "Department",
                academic_year_label: student.academic_year?.label,
              }}
              barcodeValue={activeBarcode.barcode_value}
            />
          ) : (
            <div className="p-8 text-center text-sm text-rose-600">
              No active barcode found. Click Regenerate to assign one.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
