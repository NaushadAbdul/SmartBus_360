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
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update profile.");
      } else {
        setStudent((prev) => ({
          ...json.student,
          bus_number: json.student.bus_number ?? prev.bus_number ?? null,
          bus_route: json.student.bus_route ?? prev.bus_route ?? null,
          bus_stop: json.student.bus_stop ?? prev.bus_stop ?? null,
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
              Click <strong>Edit Profile</strong> to verify your details &amp; add your Phone Number.
            </span>
          </div>
        )}

        {/* Reference-Styled Student Profile Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-3xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-20px_rgba(11,67,184,0.2)] overflow-hidden"
        >
          {/* Royal Cobalt Banner with Subtle AMRITA SAI Campus Building Silhouette */}
          <div className="relative bg-gradient-to-r from-[#07369e] via-[#0d4cd3] to-[#1a62f0] px-6 sm:px-8 pt-7 pb-10 text-white overflow-hidden">
            {/* Decorative dot clusters matching reference top corners */}
            <div
              className="pointer-events-none absolute top-3 left-3 w-16 h-12 opacity-25"
              style={{
                backgroundImage: "radial-gradient(#ffffff 1.4px, transparent 1.4px)",
                backgroundSize: "8px 8px",
              }}
            />
            <div
              className="pointer-events-none absolute top-3 right-3 w-16 h-12 opacity-25"
              style={{
                backgroundImage: "radial-gradient(#ffffff 1.4px, transparent 1.4px)",
                backgroundSize: "8px 8px",
              }}
            />

            {/* Architectural AMRITA SAI campus building illustration backdrop on right */}
            <svg
              viewBox="0 0 420 180"
              aria-hidden="true"
              className="pointer-events-none hidden md:block absolute right-4 bottom-1 w-[360px] h-auto opacity-20 select-none"
            >
              <rect x="40" y="54" width="340" height="118" rx="4" fill="#ffffff" />
              <rect x="148" y="34" width="124" height="138" rx="4" fill="#e2ebff" />
              <rect x="164" y="42" width="92" height="16" rx="2" fill="#0d4cd3" opacity="0.55" />
              <text
                x="210"
                y="54"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="11"
                fontWeight="800"
                letterSpacing="1.5"
              >
                AMRITA SAI
              </text>
              {/* Windows grid */}
              {[58, 86, 114, 294, 322, 350].map((x) =>
                [74, 102, 130].map((y) => (
                  <rect
                    key={`${x}-${y}`}
                    x={x}
                    y={y}
                    width="16"
                    height="18"
                    rx="2"
                    fill="#0938a4"
                    opacity="0.5"
                  />
                ))
              )}
              {[164, 192, 220, 244].map((x) =>
                [78, 106].map((y) => (
                  <rect
                    key={`c-${x}-${y}`}
                    x={x}
                    y={y}
                    width="14"
                    height="18"
                    rx="2"
                    fill="#0938a4"
                    opacity="0.55"
                  />
                ))
              )}
              {/* Campus portico */}
              <rect x="184" y="132" width="52" height="40" rx="2" fill="#0938a4" opacity="0.65" />
            </svg>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
                {/* Circular Avatar + Green Online Indicator */}
                <div className="relative shrink-0 self-start sm:self-center">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white/95 bg-[#1b6ef3] shadow-lg overflow-hidden flex items-center justify-center">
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

                {/* Title, Subtitle & Glass Metadata Pills */}
                <div className="sm:border-l sm:border-white/25 sm:pl-5 space-y-2.5 min-w-0">
                  <div>
                    <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-white">
                      My Student Profile
                    </h1>
                    <div className="w-10 h-1 rounded-full bg-sky-300 mt-1.5 mb-2" />
                    <p className="text-xs sm:text-sm text-blue-100/95">
                      View and manage your student profile information.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/25 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white">
                      <GraduationCap className="w-3.5 h-3.5 text-sky-200 shrink-0" />
                      Year {student.year} • Sem {student.semester} • Sec {student.section}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/25 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      Status: {student.status}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/25 backdrop-blur-xs px-3 py-1.5 text-xs font-medium text-white max-w-full">
                      <Mail className="w-3.5 h-3.5 text-sky-200 shrink-0" />
                      <span className="truncate">{student.email}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Top-Right White Edit Profile Pill */}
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
                className="group self-start inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 text-[#0a3dab] font-bold text-xs sm:text-sm px-4 py-2.5 shadow-md transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer shrink-0"
              >
                {editing ? (
                  <>
                    <X className="w-4 h-4 text-rose-600" />
                    <span>Cancel Edit</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-4 h-4 transition-transform duration-200 group-hover:rotate-12" />
                    <span>Edit Profile</span>
                  </>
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
          <div className="p-6 sm:p-8 space-y-6">
            {/* Section Tab Heading */}
            <div className="border-b border-slate-200 pb-3">
              <div className="inline-flex items-center gap-2.5 relative pb-1">
                <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#1452d6] inline-flex items-center justify-center">
                  <User className="w-4 h-4" />
                </span>
                <span className="font-display font-bold text-base sm:text-lg text-[#0b2545]">
                  {editing ? "Edit Profile Information" : "Profile Information"}
                </span>
                <span className="absolute left-0 -bottom-[13px] w-full h-[3px] rounded-full bg-[#165ce6]" />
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#165ce6]"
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#165ce6]"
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#165ce6]"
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#165ce6]"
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
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                          Sem *
                        </label>
                        <select
                          value={form.semester}
                          onChange={(e) =>
                            setForm({ ...form, semester: Number(e.target.value) })
                          }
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
                          className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm uppercase"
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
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
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0d4cd3] hover:bg-[#093ba8] disabled:opacity-60 text-white font-bold px-5 py-2.5 text-sm transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer shadow-md shadow-blue-600/20"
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
                      className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 text-sm cursor-pointer transition-colors"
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
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex items-center gap-4 shadow-2xs hover:border-blue-200 transition-colors">
                    <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#1452d6] flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Full Name
                      </p>
                      <div className="rounded-xl bg-slate-100/80 px-3.5 py-2 text-sm font-bold text-slate-900 truncate">
                        {student.full_name}
                      </div>
                    </div>
                  </div>

                  {/* ROLL NO */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex items-center gap-4 shadow-2xs hover:border-blue-200 transition-colors">
                    <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#1452d6] flex items-center justify-center shrink-0">
                      <IdCard className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Roll No
                      </p>
                      <div className="rounded-xl bg-slate-100/80 px-3.5 py-2 text-sm font-mono font-bold text-slate-900 truncate">
                        {student.roll_number}
                      </div>
                    </div>
                  </div>

                  {/* BRANCH (Full-width row matching reference layout) */}
                  <div className="md:col-span-2 rounded-2xl border border-slate-200/90 bg-white p-4 flex items-center gap-4 shadow-2xs hover:border-blue-200 transition-colors">
                    <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#1452d6] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Branch
                      </p>
                      <div className="rounded-xl bg-slate-100/80 px-3.5 py-2 text-sm font-semibold text-slate-900 truncate">
                        {student.department?.code} — {student.department?.name}
                      </div>
                    </div>
                  </div>

                  {/* PHONE NUMBER */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex items-center gap-4 shadow-2xs hover:border-blue-200 transition-colors">
                    <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#1452d6] flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Phone Number
                      </p>
                      <div className="rounded-xl bg-slate-100/80 px-3.5 py-2 text-sm font-mono font-semibold text-slate-900 truncate">
                        {student.phone}
                      </div>
                    </div>
                  </div>

                  {/* ADMISSION YEAR / DOB */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex items-center gap-4 shadow-2xs hover:border-blue-200 transition-colors">
                    <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#1452d6] flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5" />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Academic Year &amp; DOB
                      </p>
                      <div className="rounded-xl bg-slate-100/80 px-3.5 py-2 text-sm font-semibold text-slate-900 truncate">
                        {student.academic_year?.label ?? `Admission ${student.admission_year}`}
                        {student.date_of_birth ? ` • DOB ${student.date_of_birth}` : ""}
                      </div>
                    </div>
                  </div>

                  {/* ENROLLED BUS TRANSPORT */}
                  {student.bus_number && (
                    <div className="md:col-span-2 rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4 flex items-center gap-4 shadow-2xs">
                      <span className="w-11 h-11 rounded-xl bg-blue-100 border border-blue-200 text-[#0d4cd3] flex items-center justify-center shrink-0">
                        <Bus className="w-5 h-5" />
                      </span>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-blue-900/75">
                          Enrolled College Bus &amp; Stop
                        </p>
                        <div className="rounded-xl bg-white border border-blue-100 px-3.5 py-2 text-sm font-bold text-slate-900 truncate">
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
