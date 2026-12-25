"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  Mail,
  Phone,
  Building2,
  GraduationCap,
  Edit3,
  Save,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Calendar,
} from "lucide-react";
import type { Department, Student } from "@/types/database";

export function StudentProfileClient({
  initialStudent,
  departments,
}: {
  initialStudent: Student;
  departments: Department[];
}) {
  const router = useRouter();
  const [student, setStudent] = useState<Student>(initialStudent);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: student.full_name,
    department_id: student.department_id,
    year: student.year,
    semester: student.semester,
    section: student.section,
    phone: student.phone === "Not provided" ? "" : student.phone,
    date_of_birth: student.date_of_birth ?? "",
    admission_year: student.admission_year,
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update profile.");
      } else {
        setStudent(json.student);
        setEditing(false);
        setMessage("Your profile information has been updated.");
        router.refresh();
      }
    } catch {
      setError("Network error while saving changes.");
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setForm({
      full_name: student.full_name,
      department_id: student.department_id,
      year: student.year,
      semester: student.semester,
      section: student.section,
      phone: student.phone === "Not provided" ? "" : student.phone,
      date_of_birth: student.date_of_birth ?? "",
      admission_year: student.admission_year,
    });
    setEditing(false);
    setError(null);
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">My Profile</h1>
          <p className="text-sm text-slate-500 mt-1">
            Personal profile &amp; academic enrollment details.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (editing) {
              handleCancel();
            } else {
              setMessage(null);
              setEditing(true);
            }
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold text-sm px-4 py-2.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          {editing ? (
            <>
              <X className="w-4 h-4 text-rose-300" />
              Cancel Edit
            </>
          ) : (
            <>
              <Edit3 className="w-4 h-4 text-teal-300" />
              Edit Profile
            </>
          )}
        </button>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {student.phone === "Not provided" && !editing && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            Auto-created from your <span className="font-mono">@amritasai.org.in</span> login.
            Click <strong>Edit Profile</strong> to verify your Name, Branch, Year, Section &amp; add your Phone Number.
          </span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-slate-200">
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

          <div className="space-y-1.5 flex-1 min-w-0">
            <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-xs font-bold">
              {student.status}
            </span>
            <h2 className="font-display font-extrabold text-2xl text-slate-900 mt-1">
              {student.full_name}
            </h2>
            <p className="font-mono text-sm text-slate-600">
              Roll {student.roll_number}
            </p>
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Department / Branch *
                </label>
                <select
                  required
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  minLength={7}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Year *
                  </label>
                  <select
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
                  >
                    {[1, 2, 3, 4].map((y) => (
                      <option key={y} value={y}>
                        Yr {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Sem *
                  </label>
                  <select
                    value={form.semester}
                    onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                      <option key={sem} value={sem}>
                        Sem {sem}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Sec *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={form.section}
                    onChange={(e) =>
                      setForm({ ...form, section: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Admission Year *
                </label>
                <input
                  type="number"
                  required
                  min={2000}
                  max={2100}
                  value={form.admission_year}
                  onChange={(e) =>
                    setForm({ ...form, admission_year: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Institutional Email &amp; Roll Number (Admin Managed)
                </label>
                <input
                  type="text"
                  disabled
                  value={`${student.email} • Roll ${student.roll_number}`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Your profile photograph, Roll Number, Student ID, login email, and Barcode
              identifier remain protected and can only be updated by college administration.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-sm cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {saving ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
            <div className="flex items-start gap-3">
              <Building2 className="w-4 h-4 text-teal-700 mt-1" />
              <div>
                <p className="text-xs text-slate-500">Department / Branch</p>
                <p className="font-semibold text-slate-900">
                  {student.department?.code} — {student.department?.name}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <GraduationCap className="w-4 h-4 text-teal-700 mt-1" />
              <div>
                <p className="text-xs text-slate-500">Academic Class</p>
                <p className="font-semibold text-slate-900">
                  Year {student.year} • Semester {student.semester} • Section{" "}
                  {student.section}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-teal-700 mt-1" />
              <div>
                <p className="text-xs text-slate-500">Email Address</p>
                <p className="font-medium text-slate-900">{student.email}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-teal-700 mt-1" />
              <div>
                <p className="text-xs text-slate-500">Phone Number</p>
                <p className="font-medium text-slate-900">{student.phone}</p>
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-500">Academic Year</p>
              <p className="font-medium text-slate-900">
                {student.academic_year?.label ?? "—"}
              </p>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="w-4 h-4 text-teal-700 mt-1" />
              <div>
                <p className="text-xs text-slate-500">Admission Year / DOB</p>
                <p className="font-medium text-slate-900">
                  {student.admission_year}
                  {student.date_of_birth ? ` • DOB: ${student.date_of_birth}` : ""}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
