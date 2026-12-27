"use client";

import { useState } from "react";
import Link from "next/link";
import { UserCog, UserPlus, CheckCircle2, AlertCircle, Loader2, Trash2 } from "lucide-react";
import type { Profile, StaffPermissions } from "@/types/database";

export function StaffManagementClient({ initialStaff }: { initialStaff: Profile[] }) {
  const [staff, setStaff] = useState<Profile[]>(initialStaff);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountRole, setAccountRole] = useState<"STAFF" | "DRIVER">("STAFF");
  const [perms, setPerms] = useState<StaffPermissions>({
    can_scan: true,
    can_view_attendance: true,
    can_correct_attendance: false,
    can_view_reports: false,
    can_broadcast_bus: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          role: accountRole,
          staff_permissions: perms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setError(
            `${json.error || "Session permission denied."} If you signed in as Driver/Student in another tab, please sign back in as Admin.`
          );
        } else {
          setError(json.error || "Failed to create account");
        }
      } else {
        setStaff((prev) => [json.staff, ...prev]);
        setFullName("");
        setEmail("");
        setPassword("");
        setNotice(`${accountRole === "DRIVER" ? "Bus Driver" : "Staff"} account created for ${json.staff.full_name}.`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  // Optimistic UI permission toggle with rollback on failure
  async function togglePermission(member: Profile, key: keyof StaffPermissions) {
    const prevPerms = member.staff_permissions;
    const nextPerms = {
      ...prevPerms,
      [key]: !prevPerms?.[key],
    };

    setStaff((prev) =>
      prev.map((p) => (p.id === member.id ? { ...p, staff_permissions: nextPerms } : p))
    );

    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, staff_permissions: nextPerms }),
      });
      if (res.ok) {
        const json = await res.json();
        setStaff((prev) => prev.map((p) => (p.id === member.id ? json.staff : p)));
      } else {
        setStaff((prev) =>
          prev.map((p) => (p.id === member.id ? { ...p, staff_permissions: prevPerms } : p))
        );
      }
    } catch {
      setStaff((prev) =>
        prev.map((p) => (p.id === member.id ? { ...p, staff_permissions: prevPerms } : p))
      );
    }
  }

  async function toggleActive(member: Profile) {
    const prevActive = member.is_active;
    const nextActive = !prevActive;

    setStaff((prev) =>
      prev.map((p) => (p.id === member.id ? { ...p, is_active: nextActive } : p))
    );

    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, is_active: nextActive }),
      });
      if (res.ok) {
        const json = await res.json();
        setStaff((prev) => prev.map((p) => (p.id === member.id ? json.staff : p)));
      } else {
        setStaff((prev) =>
          prev.map((p) => (p.id === member.id ? { ...p, is_active: prevActive } : p))
        );
      }
    } catch {
      setStaff((prev) =>
        prev.map((p) => (p.id === member.id ? { ...p, is_active: prevActive } : p))
      );
    }
  }

  async function handleDeleteMember(member: Profile) {
    if (
      !window.confirm(
        `Delete ${member.role.toLowerCase()} account "${member.full_name}" (${member.email})? This permanently removes their login access.`
      )
    ) {
      return;
    }

    setError(null);
    setNotice(null);
    setDeletingId(member.id);

    try {
      const res = await fetch(`/api/staff?id=${encodeURIComponent(member.id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string; deleted?: boolean };
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setError(
            `${json.error || "Session permission denied."} If you signed in as Driver/Student in another tab, please sign back in as Admin.`
          );
        } else {
          setError(json.error || "Failed to delete account");
        }
        return;
      }
      setStaff((prev) => prev.filter((p) => p.id !== member.id));
      setNotice(`Deleted account for ${member.full_name} (${member.email}).`);
    } catch {
      setError("Network error while deleting account.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Staff &amp; Role Management
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Authorize faculty or attendance staff for barcode scanning and permitted attendance
          operations.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          {/session|signed in|unauthorized|access denied/i.test(error) && (
            <Link
              href="/login"
              className="rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-semibold shrink-0"
            >
              Sign in as Admin
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreateStaff}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-teal-700" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Add {accountRole === "DRIVER" ? "Bus Driver" : "Authorized Staff"}
              </h2>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAccountRole("STAFF")}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  accountRole === "STAFF" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                Staff
              </button>
              <button
                type="button"
                onClick={() => setAccountRole("DRIVER")}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  accountRole === "DRIVER" ? "bg-[#13294b] text-white shadow-xs" : "text-slate-600"
                }`}
              >
                Driver
              </button>
            </div>
          </div>

          <input
            type="text"
            required
            placeholder={accountRole === "DRIVER" ? "Driver Name (e.g. Ravi)" : "Full Name"}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <input
            type="email"
            required
            placeholder={accountRole === "DRIVER" ? "driver22@amritasai.org.in" : "staff@amritasai.org.in"}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Initial Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />

          {accountRole === "DRIVER" ? (
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 text-xs text-teal-900">
              Driver logins sign in at <strong>/driver-login</strong> and access{" "}
              <strong>only Bus 1–33 GPS Broadcaster</strong> (no student attendance or
              admin data).
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold uppercase text-slate-500">Permissions</p>
              {(
                [
                  ["can_scan", "Barcode Scanner Access"],
                  ["can_view_attendance", "View Attendance Records"],
                  ["can_correct_attendance", "Manual Attendance Correction"],
                  ["can_view_reports", "View Analytics Reports"],
                  ["can_broadcast_bus", "Broadcast Live Bus GPS"],
                ] as [keyof StaffPermissions, string][]
              ).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(perms[k])}
                    onChange={(e) => setPerms({ ...perms, [k]: e.target.checked })}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  {label}
                </label>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold py-2.5 text-sm cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {accountRole === "DRIVER" ? "Create Driver Account" : "Create Staff Account"}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <UserCog className="w-4 h-4 text-teal-700" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Admins &amp; Authorized Staff ({staff.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {staff.map((m) => (
              <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{m.full_name}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {m.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{m.email}</p>
                </div>

                {(m.role === "STAFF" || m.role === "DRIVER") && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {m.role === "STAFF" ? (
                      (
                        [
                          ["can_scan", "Scan"],
                          ["can_view_attendance", "View"],
                          ["can_correct_attendance", "Correct"],
                          ["can_broadcast_bus", "Bus GPS"],
                        ] as [keyof StaffPermissions, string][]
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => void togglePermission(m, key)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                            m.staff_permissions?.[key]
                              ? "bg-teal-100 text-teal-800"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {label}
                        </button>
                      ))
                    ) : (
                      <span className="rounded-lg bg-teal-100 text-teal-800 px-2.5 py-1 text-xs font-semibold">
                        Bus GPS Only
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleActive(m)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                        m.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {m.is_active ? "Active" : "Disabled"}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === m.id}
                      onClick={() => void handleDeleteMember(m)}
                      aria-label={`Delete ${m.full_name}`}
                      title={`Delete ${m.full_name}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === m.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
