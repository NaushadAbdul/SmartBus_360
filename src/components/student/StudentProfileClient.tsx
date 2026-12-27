"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  User,
  Mail,
  Phone,
  GraduationCap,
  Edit3,
  Save,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Calendar,
  IdCard,
  ShieldCheck,
  Bus,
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

  const initialLetter = (student.full_name?.trim()[0] || "S").toUpperCase();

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
      const json = (await res.json()) as {
        error?: string;
        issues?: Record<string, string[] | undefined>;
        student?: Student;
      };
      if (!res.ok || !json.student) {
        const firstIssue = json.issues
          ? Object.values(json.issues).flat().find(Boolean)
          : null;
        setError(firstIssue || json.error || "Failed to update profile.");
      } else {
        const updated = json.student;
        setStudent((prev) => ({
          ...updated,
          bus_number: updated.bus_number ?? prev.bus_number ?? null,
          bus_route: updated.bus_route ?? prev.bus_route ?? null,
          bus_stop: updated.bus_stop ?? prev.bus_stop ?? null,
        }));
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
    <MotionConfig reducedMotion="user">
      <div className="max-w-5xl mx-auto space-y-5">
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{message}</span>
          </motion.div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-center gap-2.5"
          >
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}

        {student.phone === "Not provided" && !editing && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              Auto-created from your <span className="font-mono">@amritasai.org.in</span> login.
              Tap the edit icon in the banner to verify your details &amp; add your Phone Number.
            </span>
          </div>
        )}

        {/* Website Forest-Pine & Terracotta Profile Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="card-premium rounded-3xl overflow-hidden"
        >
          {/* Deep Forest Pine Banner with Real AMRITA SAI Campus Photo Background */}
          <div className="relative bg-gradient-to-r from-[#0f2b24] via-[#173f35] to-[#235447] px-6 sm:px-8 pt-7 pb-11 text-white overflow-hidden">
            {/* Real AMRITA SAI Campus Building Background at Low Opacity */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/amrita-sai-campus.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-20 mix-blend-luminosity select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0f2b24]/90 via-[#173f35]/70 to-[#173f35]/40"
            />

            {/* Decorative dot clusters matching reference corners */}
            <div
              className="pointer-events-none absolute top-3 left-3 w-16 h-12 opacity-20"
              style={{
                backgroundImage: "radial-gradient(#ffffff 1.4px, transparent 1.4px)",
                backgroundSize: "8px 8px",
              }}
            />
            <div
              className="pointer-events-none absolute top-3 right-3 w-16 h-12 opacity-20"
              style={{
                backgroundImage: "radial-gradient(#ffffff 1.4px, transparent 1.4px)",
                backgroundSize: "8px 8px",
              }}
            />

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0 flex-1">
                {/* Circular Avatar + Emerald Status Dot */}
                <div className="relative shrink-0 self-start sm:self-center">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white/95 bg-[#1b4b3f] shadow-lg overflow-hidden flex items-center justify-center">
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
                      <span className="font-display font-extrabold text-4xl sm:text-5xl text-white select-none">
                        {initialLetter}
                      </span>
                    )}
                  </div>
                  <span
                    title={`Status: ${student.status}`}
                    className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-[2.5px] border-white shadow-xs ${
                      student.status === "ACTIVE" ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                </div>

                {/* Title, Subtitle & Translucent Metadata Pills */}
                <div className="sm:border-l sm:border-white/25 sm:pl-5 space-y-2.5 min-w-0">
                  <div>
                    <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-white">
                      My Student Profile
                    </h1>
                    <div className="w-10 h-1 rounded-full bg-[#df6130] mt-1.5 mb-2" />
                    <p className="text-xs sm:text-sm text-emerald-100/90">
                      View and manage your student profile information.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/25 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white">
                      <GraduationCap className="w-3.5 h-3.5 text-[#ffb08f] shrink-0" />
                      Year {student.year} • Sem {student.semester} • Sec {student.section}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/25 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      Status: {student.status}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/25 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white max-w-full">
                      <Mail className="w-3.5 h-3.5 text-[#ffb08f] shrink-0" />
                      <span className="truncate">{student.email}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Icon-Only Edit Button (no text, accessible aria-label & tooltip) */}
              <button
                type="button"
                onClick={() => {
                  if (editing) {
                    handleCancel();
                  } else {
                    setMessage(null);
                    setError(null);
                    setEditing(true);
                  }
                }}
                aria-label={editing ? "Cancel editing profile" : "Edit profile"}
                title={editing ? "Cancel Edit" : "Edit Profile"}
                className="group self-start w-11 h-11 rounded-2xl bg-white hover:bg-[#fff5f1] text-[#173f35] hover:text-[#df6130] inline-flex items-center justify-center shadow-lg transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#df6130] focus-visible:outline-offset-2"
              >
                {editing ? (
                  <X className="w-5 h-5 text-rose-600" />
                ) : (
                  <Edit3 className="w-5 h-5 transition-transform duration-200 group-hover:rotate-12" />
                )}
              </button>
            </div>

            {/* Subtle White Wave Bottom Curve */}
            <svg
              viewBox="0 0 1440 48"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-6 sm:h-8 text-white"
            >
              <path
                fill="currentColor"
                d="M0,12 C320,48 760,0 1440,32 L1440,48 L0,48 Z"
              />
            </svg>
          </div>

          {/* Card Content Section */}
          <div className="p-6 sm:p-8 space-y-6 bg-white">
            {/* Section Tab Heading */}
            <div className="border-b border-[#e8e5dc] pb-3">
              <div className="inline-flex items-center gap-2.5 relative pb-1">
                <span className="w-8 h-8 rounded-lg bg-[#173f35]/10 border border-[#173f35]/15 text-[#173f35] inline-flex items-center justify-center">
                  <User className="w-4 h-4" />
                </span>
                <span className="font-display font-bold text-base sm:text-lg text-[#161b22]">
                  {editing ? "Edit Profile Information" : "Profile Information"}
                </span>
                <span className="absolute left-0 -bottom-[13px] w-full h-[3px] rounded-full bg-[#df6130]" />
              </div>
            </div>

            <AnimatePresence mode="wait">
              {editing ? (
                <motion.form
                  key="edit-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  onSubmit={handleSave}
                  className="space-y-5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={form.full_name}
                        onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                        className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3.5 py-2.5 text-sm text-[#161b22] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#df6130]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Department / Branch *
                      </label>
                      <select
                        required
                        value={form.department_id}
                        onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                        className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3.5 py-2.5 text-sm text-[#161b22] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#df6130]"
                      >
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        minLength={7}
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3.5 py-2.5 text-sm text-[#161b22] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#df6130]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={form.date_of_birth}
                        onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                        className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3.5 py-2.5 text-sm text-[#161b22] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#df6130]"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                          Year *
                        </label>
                        <select
                          value={form.year}
                          onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                          className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-2.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#df6130]"
                        >
                          {[1, 2, 3, 4].map((y) => (
                            <option key={y} value={y}>
                              Yr {y}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                          Sem *
                        </label>
                        <select
                          value={form.semester}
                          onChange={(e) =>
                            setForm({ ...form, semester: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-2.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#df6130]"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                            <option key={sem} value={sem}>
                              Sem {sem}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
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
                          className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-2.5 py-2.5 text-sm uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#df6130]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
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
                        className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#df6130]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Institutional Email &amp; Roll No (Admin Managed)
                      </label>
                      <input
                        type="text"
                        disabled
                        value={`${student.email} • Roll No: ${student.roll_number}`}
                        className="w-full rounded-xl border border-[#e5e2d9] bg-[#f4f3ee] px-3.5 py-2.5 text-sm text-slate-500"
                      />
                    </div>
                  </div>

                  <p className="text-xs text-slate-500">
                    Your profile photograph, Roll Number, Student ID, login email, and Barcode
                    identifier remain protected and can only be updated by college administration.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-terracotta inline-flex items-center gap-2 rounded-full font-bold px-6 py-2.5 text-sm"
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
                      className="btn-ivory rounded-full font-semibold px-5 py-2.5 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.form>
              ) : (
                <motion.div
                  key="view-grid"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  {/* FULL NAME */}
                  <div className="interactive-card rounded-2xl border border-[#e5e2d9] bg-white p-4 flex items-center gap-4 shadow-2xs">
                    <span className="w-11 h-11 rounded-xl bg-[#173f35]/8 border border-[#173f35]/15 text-[#173f35] flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Full Name
                      </p>
                      <div className="rounded-xl bg-[#f7f6f2] px-3.5 py-2 text-sm font-bold text-[#161b22] truncate">
                        {student.full_name}
                      </div>
                    </div>
                  </div>

                  {/* ROLL NO */}
                  <div className="interactive-card rounded-2xl border border-[#e5e2d9] bg-white p-4 flex items-center gap-4 shadow-2xs">
                    <span className="w-11 h-11 rounded-xl bg-[#173f35]/8 border border-[#173f35]/15 text-[#173f35] flex items-center justify-center shrink-0">
                      <IdCard className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Roll No
                      </p>
                      <div className="rounded-xl bg-[#f7f6f2] px-3.5 py-2 text-sm font-mono font-bold text-[#161b22] truncate">
                        {student.roll_number}
                      </div>
                    </div>
                  </div>

                  {/* BRANCH (Full-width row) */}
                  <div className="interactive-card md:col-span-2 rounded-2xl border border-[#e5e2d9] bg-white p-4 flex items-center gap-4 shadow-2xs">
                    <span className="w-11 h-11 rounded-xl bg-[#173f35]/8 border border-[#173f35]/15 text-[#173f35] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Branch
                      </p>
                      <div className="rounded-xl bg-[#f7f6f2] px-3.5 py-2 text-sm font-semibold text-[#161b22] truncate">
                        {student.department?.code} — {student.department?.name}
                      </div>
                    </div>
                  </div>

                  {/* PHONE NUMBER */}
                  <div className="interactive-card rounded-2xl border border-[#e5e2d9] bg-white p-4 flex items-center gap-4 shadow-2xs">
                    <span className="w-11 h-11 rounded-xl bg-[#173f35]/8 border border-[#173f35]/15 text-[#173f35] flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Phone Number
                      </p>
                      <div className="rounded-xl bg-[#f7f6f2] px-3.5 py-2 text-sm font-mono font-semibold text-[#161b22] truncate">
                        {student.phone}
                      </div>
                    </div>
                  </div>

                  {/* ACADEMIC YEAR & DOB */}
                  <div className="interactive-card rounded-2xl border border-[#e5e2d9] bg-white p-4 flex items-center gap-4 shadow-2xs">
                    <span className="w-11 h-11 rounded-xl bg-[#173f35]/8 border border-[#173f35]/15 text-[#173f35] flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Academic Year &amp; DOB
                      </p>
                      <div className="rounded-xl bg-[#f7f6f2] px-3.5 py-2 text-sm font-semibold text-[#161b22] truncate">
                        {student.academic_year?.label ?? `Admission ${student.admission_year}`}
                        {student.date_of_birth ? ` • DOB ${student.date_of_birth}` : ""}
                      </div>
                    </div>
                  </div>

                  {/* ENROLLED BUS TRANSPORT */}
                  {student.bus_number && (
                    <div className="interactive-card md:col-span-2 rounded-2xl border border-[#df6130]/25 bg-[#fff8f5] p-4 flex items-center gap-4 shadow-2xs">
                      <span className="w-11 h-11 rounded-xl bg-[#df6130]/12 border border-[#df6130]/20 text-[#df6130] flex items-center justify-center shrink-0">
                        <Bus className="w-5 h-5" />
                      </span>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9c3e1a]">
                          Enrolled College Bus &amp; Stop
                        </p>
                        <div className="rounded-xl bg-white border border-[#f2dfd6] px-3.5 py-2 text-sm font-bold text-[#161b22] truncate">
                          Bus {student.bus_number}
                          {student.bus_route ? ` • Route: ${student.bus_route}` : ""}
                          {student.bus_stop ? ` • Stop: ${student.bus_stop}` : ""}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
