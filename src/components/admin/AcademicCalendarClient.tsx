"use client";

import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type {
  AcademicCalendarDay,
  AcademicYear,
  AttendanceSession,
  CalendarDayType,
} from "@/types/database";

interface Props {
  initialYears: AcademicYear[];
  initialCalendarDays: AcademicCalendarDay[];
  initialSessions: AttendanceSession[];
  todayIST: string;
}

export function AcademicCalendarClient({
  initialYears,
  initialCalendarDays,
  initialSessions,
  todayIST,
}: Props) {
  const [years, setYears] = useState(initialYears);
  const [days, setDays] = useState(initialCalendarDays);
  const [sessions, setSessions] = useState(initialSessions);
  const [selectedYearId, setSelectedYearId] = useState(
    initialYears.find((y) => y.is_current)?.id ?? initialYears[0]?.id ?? ""
  );

  // Day form
  const [dayDate, setDayDate] = useState(todayIST);
  const [dayType, setDayType] = useState<CalendarDayType>("PUBLIC_HOLIDAY");
  const [dayTitle, setDayTitle] = useState("");
  const [savingDay, setSavingDay] = useState(false);

  // Finalize form
  const [finalizeDate, setFinalizeDate] = useState(todayIST);
  const [finalizeSessionId, setFinalizeSessionId] = useState(
    initialSessions.find((s) => s.is_default)?.id ?? initialSessions[0]?.id ?? ""
  );
  const [finalizing, setFinalizing] = useState(false);

  // New academic year form
  const [newYearLabel, setNewYearLabel] = useState("");
  const [newYearStart, setNewYearStart] = useState("");
  const [newYearEnd, setNewYearEnd] = useState("");

  // New session form
  const [sessCode, setSessCode] = useState("");
  const [sessName, setSessName] = useState("");

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reloadAll() {
    const res = await fetch("/api/academic-calendar");
    if (res.ok) {
      const json = await res.json();
      setYears(json.academicYears ?? []);
      setDays(json.calendarDays ?? []);
      setSessions(json.sessions ?? []);
    }
  }

  async function handleSaveDay(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingDay(true);
    try {
      const res = await fetch("/api/academic-calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academic_year_id: selectedYearId,
          calendar_date: dayDate,
          day_type: dayType,
          title: dayTitle || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save calendar entry");
      } else {
        setNotice(`Saved ${dayDate} as ${dayType.replace("_", " ")}.`);
        setDayTitle("");
        await reloadAll();
      }
    } finally {
      setSavingDay(false);
    }
  }

  async function handleFinalizeDay(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setFinalizing(true);
    try {
      const res = await fetch("/api/academic-calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "FINALIZE_DAY",
          academic_year_id: selectedYearId,
          calendar_date: finalizeDate,
          session_id: finalizeSessionId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to finalize day");
      } else {
        setNotice(
          `Finalized ${json.finalizedDate}. Generated ${json.absencesGenerated} ABSENT records for unmarked active students.`
        );
        await reloadAll();
      }
    } finally {
      setFinalizing(false);
    }
  }

  async function handleCreateYear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/academic-calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_YEAR",
        label: newYearLabel,
        start_date: newYearStart,
        end_date: newYearEnd,
        is_current: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to add academic year");
    } else {
      setNewYearLabel("");
      setNewYearStart("");
      setNewYearEnd("");
      setNotice("Academic year created and set as current.");
      await reloadAll();
    }
  }

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/academic-calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPSERT_SESSION",
        code: sessCode,
        name: sessName,
        is_active: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to save session");
    } else {
      setSessCode("");
      setSessName("");
      setNotice("Attendance session added.");
      await reloadAll();
    }
  }

  async function toggleSessionActive(s: AttendanceSession) {
    const prevActive = s.is_active;
    setSessions((prev) =>
      prev.map((item) => (item.id === s.id ? { ...item, is_active: !prevActive } : item))
    );
    try {
      const res = await fetch("/api/academic-calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPSERT_SESSION",
          id: s.id,
          code: s.code,
          name: s.name,
          start_time: s.start_time,
          end_time: s.end_time,
          is_active: !prevActive,
          is_default: s.is_default,
        }),
      });
      if (!res.ok) {
        setSessions((prev) =>
          prev.map((item) => (item.id === s.id ? { ...item, is_active: prevActive } : item))
        );
      }
    } catch {
      setSessions((prev) =>
        prev.map((item) => (item.id === s.id ? { ...item, is_active: prevActive } : item))
      );
    }
  }

  const visibleDays = days.filter((d) => d.academic_year_id === selectedYearId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Academic Calendar &amp; Attendance Finalization
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure academic years, holidays, special working days, attendance sessions, and
          working-day finalization (required before unmarked students display as Absent).
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Configure Calendar Day */}
        <form
          onSubmit={handleSaveDay}
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-teal-700" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Mark Holiday, Exam, or Working Day
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Academic Year
              </label>
              <select
                value={selectedYearId}
                onChange={(e) => setSelectedYearId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.label} {y.is_current ? "(Current)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Calendar Date
              </label>
              <input
                type="date"
                required
                value={dayDate}
                onChange={(e) => setDayDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Day Classification
              </label>
              <select
                value={dayType}
                onChange={(e) => setDayType(e.target.value as CalendarDayType)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="WORKING">Working Day</option>
                <option value="PUBLIC_HOLIDAY">Public Holiday</option>
                <option value="COLLEGE_HOLIDAY">College Holiday</option>
                <option value="WEEKLY_HOLIDAY">Weekly Holiday</option>
                <option value="EXAM">Examination Period</option>
                <option value="SPECIAL_WORKING">Special Working Day</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Title / Event Name
              </label>
              <input
                type="text"
                value={dayTitle}
                onChange={(e) => setDayTitle(e.target.value)}
                placeholder="e.g., Independence Day / Mid-Sem Exam"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingDay}
            className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            {savingDay && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Calendar Entry
          </button>
        </form>

        {/* Finalize Working Day */}
        <form
          onSubmit={handleFinalizeDay}
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-600" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Finalize Working Day Attendance
            </h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Finalizing a working day marks unmarked active students as{" "}
            <strong className="text-rose-700">ABSENT</strong> for the selected date &amp;
            session. Future dates and holidays are automatically blocked.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Date to Finalize
              </label>
              <input
                type="date"
                required
                max={todayIST}
                value={finalizeDate}
                onChange={(e) => setFinalizeDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Attendance Session
              </label>
              <select
                value={finalizeSessionId}
                onChange={(e) => setFinalizeSessionId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {sessions
                  .filter((s) => s.is_active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={finalizing}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            {finalizing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Finalize Working Day &amp; Generate Absences
          </button>
        </form>
      </div>

      {/* Calendar Entries Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display font-bold text-base text-slate-900">
            Configured Calendar Dates ({visibleDays.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Day Type</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Finalized</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDays.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No custom calendar entries added yet. Weekly holidays from Settings apply
                    automatically.
                  </td>
                </tr>
              ) : (
                visibleDays.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {d.calendar_date}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{d.day_type}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{d.title || "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          d.is_finalized
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {d.is_finalized ? "FINALIZED" : "OPEN"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Academic Years & Attendance Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="font-display font-bold text-base text-slate-900">
            Academic Years
          </h2>
          <div className="space-y-2">
            {years.map((y) => (
              <div
                key={y.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{y.label}</span>
                  <span className="text-slate-500 ml-2 font-mono">
                    {y.start_date} → {y.end_date}
                  </span>
                </div>
                {y.is_current && (
                  <span className="rounded-full bg-teal-100 text-teal-800 px-2.5 py-0.5 font-bold">
                    CURRENT
                  </span>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateYear} className="pt-3 border-t border-slate-200 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">Add New Academic Year</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="2027-2028"
                value={newYearLabel}
                onChange={(e) => setNewYearLabel(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="date"
                required
                value={newYearStart}
                onChange={(e) => setNewYearStart(e.target.value)}
                className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
              />
              <input
                type="date"
                required
                value={newYearEnd}
                onChange={(e) => setNewYearEnd(e.target.value)}
                className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#13294b] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Academic Year
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-700" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Attendance Sessions
            </h2>
          </div>
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{s.name}</span>{" "}
                  <span className="font-mono text-slate-500">({s.code})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleSessionActive(s)}
                  className={`rounded-full px-2.5 py-0.5 font-bold cursor-pointer ${
                    s.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {s.is_active ? "ACTIVE" : "DISABLED"}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSession} className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              placeholder="Code (e.g. LAB)"
              value={sessCode}
              onChange={(e) => setSessCode(e.target.value.toUpperCase())}
              className="w-full sm:w-32 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              required
              placeholder="Session Name (e.g. Lab Session)"
              value={sessName}
              onChange={(e) => setSessName(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#13294b] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
