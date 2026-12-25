"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  UserPlus,
  QrCode,
  User,
  ExternalLink,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Users,
} from "lucide-react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Department, Student } from "@/types/database";

interface Props {
  initialStudents: Student[];
  departments: Department[];
}

export function StudentsDirectoryClient({ initialStudents, departments }: Props) {
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(initialStudents.length);
  const [loading, setLoading] = useState(false);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    const controller = new AbortController();
    const qs = new URLSearchParams({
      page: String(page),
      limit: "25",
    });
    if (debouncedQ.trim()) qs.set("q", debouncedQ.trim());
    if (deptFilter !== "ALL") qs.set("department_id", deptFilter);
    if (yearFilter !== "ALL") qs.set("year", yearFilter);
    if (statusFilter !== "ALL") qs.set("status", statusFilter);

    fetch(`/api/students?${qs.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        setStudents(json.students ?? []);
        if (json.pagination) {
          setTotalPages(json.pagination.totalPages ?? 1);
          setTotalCount(json.pagination.total ?? 0);
        }
      })
      .catch(() => {
        // Ignore abort errors
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQ, deptFilter, yearFilter, statusFilter, page]);

  // Optimistic UI toggle with automatic rollback on failure
  async function toggleStatus(student: Student) {
    const previousStatus = student.status;
    const nextStatus = previousStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE";

    setStudents((prev) =>
      prev.map((item) =>
        item.id === student.id ? { ...item, status: nextStatus } : item
      )
    );

    try {
      const res = await fetch(`/api/students/${student.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        const json = await res.json();
        setStudents((prev) =>
          prev.map((item) => (item.id === student.id ? json.student : item))
        );
      } else {
        setStudents((prev) =>
          prev.map((item) =>
            item.id === student.id ? { ...item, status: previousStatus } : item
          )
        );
      }
    } catch {
      setStudents((prev) =>
        prev.map((item) =>
          item.id === student.id ? { ...item, status: previousStatus } : item
        )
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Student Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {totalCount} registered students • Automatically linked to Code 128 barcodes
          </p>
        </div>
        <Link
          href="/admin/students/add"
          className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] text-white font-semibold text-sm px-4 py-2.5 transition-colors shadow-sm"
        >
          <UserPlus className="w-4 h-4 text-teal-300" />
          Add New Student
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search name, ID, roll no, email..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <select
          value={deptFilter}
          onChange={(e) => {
            setPage(1);
            setDeptFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          value={yearFilter}
          onChange={(e) => {
            setPage(1);
            setYearFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="ALL">All Years</option>
          {[1, 2, 3, 4].map((y) => (
            <option key={y} value={String(y)}>
              Year {y}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
          <option value="GRADUATED">GRADUATED</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>
      </div>

      {/* Empty State */}
      {students.length === 0 && !loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
            <Users className="w-6 h-6 text-slate-500" />
          </div>
          <h2 className="font-display font-bold text-base text-slate-900">
            No matching students found
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Try adjusting your search or filter criteria, or register a new student to
            generate their Code 128 barcode automatically.
          </p>
          <Link
            href="/admin/students/add"
            className="inline-flex items-center gap-2 rounded-xl bg-[#13294b] text-white font-semibold text-xs px-4 py-2.5"
          >
            <UserPlus className="w-4 h-4 text-teal-300" />
            Add New Student
          </Link>
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className={`md:hidden space-y-3 ${loading ? "opacity-70" : ""}`}>
            {students.map((s) => {
              const activeBarcode = s.barcodes?.find((b) => b.status === "ACTIVE");
              return (
                <div
                  key={s.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                        {s.photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={s.photo_url}
                            alt={s.full_name}
                            loading="lazy"
                            decoding="async"
                            width={44}
                            height={44}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{s.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{s.email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleStatus(s)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                        s.status === "ACTIVE"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {s.status}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <div>
                      <span className="text-slate-500">Roll / ID:</span>{" "}
                      <span className="font-mono font-semibold text-slate-800">
                        {s.roll_number}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Class:</span>{" "}
                      <span className="font-medium text-slate-800">
                        {s.department?.code ?? "—"} Yr {s.year}-{s.section}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500">Barcode:</span>{" "}
                      <span className="font-mono font-semibold text-teal-800">
                        {activeBarcode ? activeBarcode.barcode_value : "None"}
                      </span>
                    </div>
                  </div>

                  <Link
                    href={`/admin/students/${s.id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    Profile &amp; Barcode
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div
            className={`hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden ${
              loading ? "opacity-70" : ""
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3.5">Student</th>
                    <th className="px-4 py-3.5">Student ID / Roll</th>
                    <th className="px-4 py-3.5">Department &amp; Class</th>
                    <th className="px-4 py-3.5">Barcode Token</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => {
                    const activeBarcode = s.barcodes?.find((b) => b.status === "ACTIVE");
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                              {s.photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={s.photo_url}
                                  alt={s.full_name}
                                  loading="lazy"
                                  decoding="async"
                                  width={40}
                                  height={40}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-5 h-5 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{s.full_name}</p>
                              <p className="text-xs text-slate-500">{s.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs">
                          <p className="font-semibold text-slate-800">{s.student_id}</p>
                          <p className="text-slate-500">Roll: {s.roll_number}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-800">
                            {s.department?.code ?? "—"}
                          </p>
                          <p className="text-xs text-slate-500">
                            Yr {s.year} • Sem {s.semester} • Sec {s.section}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          {activeBarcode ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 font-mono text-xs text-slate-800">
                              <QrCode className="w-3.5 h-3.5 text-teal-700" />
                              {activeBarcode.barcode_value}
                            </span>
                          ) : (
                            <span className="text-xs text-rose-600 font-medium">
                              No Active Barcode
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => void toggleStatus(s)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors ${
                              s.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                            }`}
                          >
                            {s.status === "ACTIVE" ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {s.status}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link
                            href={`/admin/students/${s.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800"
                          >
                            Profile &amp; Barcode
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Bar */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between bg-white rounded-2xl border border-slate-200 px-4 py-3 text-xs">
              <span className="text-slate-600">
                Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
