"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UserPlus,
  Upload,
  Loader2,
  AlertCircle,
  QrCode,
  ArrowLeft,
  User,
  Bus,
} from "lucide-react";
import {
  isInstitutionalStudentEmail,
  STUDENT_ALLOWED_DOMAIN,
} from "@/lib/validators/schemas";
import { convertImageFileToWebp } from "@/lib/utils/image-webp";
import { getBusRouteForCode, ROSTER_BUS_ROUTES } from "@/lib/utils/geo";
import type { AcademicYear, Department } from "@/types/database";

interface Props {
  departments: Department[];
  academicYears: AcademicYear[];
}

export function StudentRegistrationForm({ departments, academicYears }: Props) {
  const router = useRouter();
  const defaultYearId =
    academicYears.find((a) => a.is_current)?.id ?? academicYears[0]?.id ?? "";

  const [form, setForm] = useState({
    full_name: "",
    student_id: "",
    roll_number: "",
    email: "",
    phone: "",
    department_id: departments[0]?.id ?? "",
    academic_year_id: defaultYearId,
    year: 1,
    semester: 1,
    section: "A",
    date_of_birth: "",
    admission_year: new Date().getFullYear(),
    status: "ACTIVE" as const,
    bus_number: "" as string | number,
    bus_route: "",
    bus_stop: "",
    photo_url: "",
    portal_password: "",
    send_verification_email: false,
  });

  const officialBusNumbers = Object.keys(ROSTER_BUS_ROUTES)
    .map(Number)
    .sort((a, b) => a - b);
  const otherBusNumbers = Array.from({ length: 33 }, (_, i) => i + 1).filter(
    (n) => !(n in ROSTER_BUS_ROUTES)
  );

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);

    try {
      const webpFile = await convertImageFileToWebp(file, 640, 0.82);
      const fd = new FormData();
      fd.append("file", webpFile);
      fd.append("folder", "students");
      const res = await fetch("/api/upload/photo", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to upload photo.");
      } else {
        setForm((prev) => ({ ...prev, photo_url: json.url }));
      }
    } catch {
      setError("Network error while uploading photograph.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isInstitutionalStudentEmail(form.email)) {
      setError(
        `Only official ${STUDENT_ALLOWED_DOMAIN} college email addresses are allowed for students. Personal accounts are not permitted.`
      );
      return;
    }

    setSubmitting(true);

    try {
      const idemKey = `reg-${form.student_id}-${Date.now()}`;
      const res = await fetch("/api/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to register student.");
        setSubmitting(false);
        return;
      }

      router.push(`/admin/students/${json.student.id}?created=1`);
      router.refresh();
    } catch {
      setError("Network error while registering student.");
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link
          href="/admin/students"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Student Directory
        </Link>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Register New Student
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Submitting this form automatically generates a unique, non-guessable Code 128
          barcode and digital ID card in PostgreSQL.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6"
      >
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Photo Upload Row */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-slate-200">
          <div className="w-24 h-28 rounded-xl border border-slate-300 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
            {form.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.photo_url}
                alt="Student preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-10 h-10 text-slate-400" />
            )}
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-800">
              Student Profile Photograph
            </label>
            <p className="text-xs text-slate-500">
              Displayed on the student&apos;s ID card and on the mobile scanner verification screen.
              Max 4 MB (JPG, PNG, WebP).
            </p>
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
              {uploadingPhoto ? (
                <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
              ) : (
                <Upload className="w-4 h-4 text-teal-700" />
              )}
              {uploadingPhoto ? "Uploading..." : "Upload Photograph"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {/* Core Identity Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="e.g., Rahul Kumar"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Unique Student ID *
            </label>
            <input
              type="text"
              required
              value={form.student_id}
              onChange={(e) => setForm({ ...form, student_id: e.target.value.toUpperCase() })}
              placeholder="e.g., STU2026001"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Roll Number *
            </label>
            <input
              type="text"
              required
              value={form.roll_number}
              onChange={(e) => setForm({ ...form, roll_number: e.target.value.toUpperCase() })}
              placeholder="e.g., 26CSE001"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              College Email ({STUDENT_ALLOWED_DOMAIN}) *
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={`24aj1a4231${STUDENT_ALLOWED_DOMAIN}`}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 98765 43210"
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
              Academic Year *
            </label>
            <select
              required
              value={form.academic_year_id}
              onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label} {ay.is_current ? "(Current)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Year *
            </label>
            <select
              value={form.year}
              onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              {[1, 2, 3, 4].map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Semester *
            </label>
            <select
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                <option key={sem} value={sem}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Section *
            </label>
            <input
              type="text"
              required
              maxLength={10}
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value.toUpperCase() })}
              placeholder="A"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase"
            />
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
              onChange={(e) => setForm({ ...form, admission_year: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Enrollment Status *
            </label>
            <select
              value={form.status}
              onChange={(e) =>
                setForm({
                  ...form,
                  status: e.target.value as typeof form.status,
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              <Bus className="w-3.5 h-3.5 text-teal-700" />
              College Bus Number
            </label>
            <select
              value={form.bus_number}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) {
                  setForm({
                    ...form,
                    bus_number: "",
                    bus_route: "",
                  });
                  return;
                }
                const num = Number(raw);
                setForm({
                  ...form,
                  bus_number: num,
                  bus_route: getBusRouteForCode(num),
                });
              }}
              aria-label="College Bus Number"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="">Not Assigned (Select Bus)</option>
              <optgroup label="Active College Buses">
                {officialBusNumbers.map((num) => (
                  <option key={num} value={num}>
                    {ROSTER_BUS_ROUTES[num]}
                  </option>
                ))}
              </optgroup>
              {otherBusNumbers.length > 0 && (
                <optgroup label="Additional Bus Numbers (1–33)">
                  {otherBusNumbers.map((num) => (
                    <option key={num} value={num}>
                      Bus {num} — College Route
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Boarding Stop (Optional)
            </label>
            <input
              type="text"
              value={form.bus_stop}
              onChange={(e) => setForm({ ...form, bus_stop: e.target.value })}
              placeholder="e.g., KESARAPALLI or SWATHI CENTER"
              disabled={!form.bus_number}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Student Portal Login Password (Optional if using Google @amritasai.org.in)
            </label>
            <input
              type="password"
              minLength={6}
              value={form.portal_password}
              onChange={(e) => setForm({ ...form, portal_password: e.target.value })}
              placeholder="Min 6 chars — or leave blank for Google Sign-In / Verification Email"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={form.send_verification_email}
                onChange={(e) =>
                  setForm({ ...form, send_verification_email: e.target.checked })
                }
                className="rounded border-slate-300 text-teal-600"
              />
              Send Supabase verification email to the student&apos;s @amritasai.org.in inbox
            </label>
          </div>
        </div>

        {/* Auto-Barcode Assurance Banner */}
        <div className="rounded-xl bg-teal-50 border border-teal-200 p-4 flex items-center gap-3 text-sm text-teal-900">
          <QrCode className="w-5 h-5 text-teal-700 shrink-0" />
          <p>
            <strong>Automatic Code 128 Barcode Generation:</strong> Upon saving, the system
            automatically assigns an opaque, non-guessable barcode identifier to this student
            and opens their printable ID card.
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Link
            href="/admin/students"
            className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || uploadingPhoto}
            className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] disabled:opacity-60 text-white font-semibold px-6 py-2.5 text-sm transition-colors cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4 text-teal-300" />
            )}
            {submitting ? "Saving & Generating Barcode..." : "Register Student & Generate Barcode"}
          </button>
        </div>
      </form>
    </div>
  );
}
