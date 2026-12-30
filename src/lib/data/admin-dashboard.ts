import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/utils/ist-date";
import { MONTH_NAMES } from "@/lib/attendance/register-engine";
import { cacheThrough } from "@/lib/cache/redis";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";
import { loadRosterEntries } from "@/lib/data/bus-attendance";
import { normalizeRegNo } from "@/lib/auth/transport-roster";
import { getBusRouteForCode, parseBusCodeFromLabel } from "@/lib/utils/geo";

export interface BusAttendanceMetric {
  busNumber: number;
  busLabel: string;
  routeName: string;
  totalStudents: number;
  activeStudents: number;
  todayPresent: number;
  todayAbsent: number;
  attendancePct: number;
}

export interface AdminDashboardMetrics {
  todayDate: string;
  totalStudents: number;
  activeStudents: number;
  todayPresent: number;
  todayAbsent: number;
  todayPercentage: number;
  buses: BusAttendanceMetric[];
  departments: {
    id: string;
    code: string;
    name: string;
    totalStudents: number;
    activeStudents: number;
    todayPresent: number;
    attendancePct: number;
  }[];
  monthlyTrends: {
    month: string;
    presentCount: number;
    absentCount: number;
    attendancePct: number;
  }[];
  recentRegistrations: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    department_code: string;
    year: number;
    section: string;
    status: string;
    created_at: string;
  }[];
  recentScans: {
    id: string;
    barcode_value: string;
    result: string;
    failure_reason: string | null;
    scanned_at: string;
    student_name: string | null;
    student_code: string | null;
  }[];
  recentAttendance: {
    id: string;
    attendance_date: string;
    marked_at: string;
    status: string;
    source: string;
    student_name: string;
    student_code: string;
    roll_number: string;
    department_code: string;
    session_name: string;
  }[];
}

export async function getAdminDashboardMetrics(
  busNumberFilter?: number | null
): Promise<AdminDashboardMetrics> {
  const todayDate = getISTDateString();
  const cacheKey = `cache:admin-dashboard:${todayDate}:bus-${busNumberFilter ?? "ALL"}`;

  return cacheThrough(cacheKey, 25, async () => {
    const admin = createSupabaseAdminClient();
    const currentYear = Number(todayDate.slice(0, 4));
    const yearStart = `${currentYear}-01-01`;
    const yearEnd = `${currentYear}-12-31`;

    const [
      rosterEntries,
      { data: dbBuses },
      { data: departments },
      { data: students },
      { data: todayAttendance },
      { data: yearAttendance },
      { data: recentRegs },
      { data: recentScans },
      { data: recentAtt },
    ] = await supabaseBreaker.execute(async () => {
      return await Promise.all([
        loadRosterEntries(),
        admin
          .from("buses")
          .select("id, bus_number, bus_code, route_name")
          .eq("is_active", true)
          .then((res) =>
            res.error && /column .* does not exist/i.test(res.error.message || "")
              ? admin.from("buses").select("id, bus_number, route_name").eq("is_active", true)
              : res
          ),
        admin.from("departments").select("id, code, name").eq("is_active", true).order("code"),
        admin
          .from("students")
          .select(
            "id, student_id, full_name, roll_number, email, department_id, year, section, status, bus_number, created_at"
          )
          .then((res) =>
            res.error && /column .* does not exist/i.test(res.error.message || "")
              ? admin
                  .from("students")
                  .select(
                    "id, student_id, full_name, roll_number, email, department_id, year, section, status, created_at"
                  )
              : res
          ),
        admin
          .from("attendance")
          .select("student_id, status, bus_id")
          .eq("attendance_date", todayDate)
          .then((res) =>
            res.error && /column .* does not exist/i.test(res.error.message || "")
              ? admin
                  .from("attendance")
                  .select("student_id, status")
                  .eq("attendance_date", todayDate)
              : res
          ),
        admin
          .from("attendance")
          .select("attendance_date, status, student_id, bus_id")
          .gte("attendance_date", yearStart)
          .lte("attendance_date", yearEnd)
          .then((res) =>
            res.error && /column .* does not exist/i.test(res.error.message || "")
              ? admin
                  .from("attendance")
                  .select("attendance_date, status, student_id")
                  .gte("attendance_date", yearStart)
                  .lte("attendance_date", yearEnd)
              : res
          ),
        admin
          .from("students")
          .select(
            "id, student_id, full_name, roll_number, year, section, status, created_at, departments(code)"
          )
          .order("created_at", { ascending: false })
          .limit(6),
        admin
          .from("scan_logs")
          .select(
            "id, barcode_value, result, failure_reason, scanned_at, students(full_name, student_id)"
          )
          .order("scanned_at", { ascending: false })
          .limit(8),
        admin
          .from("attendance")
          .select(
            "id, attendance_date, marked_at, status, source, students(full_name, student_id, roll_number, departments(code)), attendance_sessions(name)"
          )
          .order("marked_at", { ascending: false })
          .limit(8),
      ]);
    }, 8000);

    type DbBusLite = {
      id: string;
      bus_number: string;
      bus_code?: number | null;
      route_name: string | null;
    };

    type DbStudentLite = {
      id: string;
      student_id: string;
      full_name: string;
      roll_number: string;
      email?: string | null;
      department_id: string;
      year: number;
      section: string;
      status: string;
      bus_number?: number | null;
      created_at: string;
    };

    const busNumById = new Map<string, number>();
    const dbRouteByNum = new Map<number, string>();
    for (const b of (dbBuses ?? []) as DbBusLite[]) {
      const parsed = parseBusCodeFromLabel(b.bus_number, b.bus_code);
      if (parsed) {
        busNumById.set(b.id, parsed);
        if (b.route_name && !dbRouteByNum.has(parsed)) {
          dbRouteByNum.set(parsed, b.route_name);
        }
      }
    }

    const allStudents = (students ?? []) as DbStudentLite[];
    const studentById = new Map<string, DbStudentLite>();
    const studentByNormReg = new Map<string, DbStudentLite>();
    for (const st of allStudents) {
      studentById.set(st.id, st);
      const nRoll = normalizeRegNo(st.roll_number || "");
      const nSid = normalizeRegNo(st.student_id || "");
      const nMail = normalizeRegNo(((st.email || "").split("@")[0] || ""));
      if (nRoll) studentByNormReg.set(nRoll, st);
      if (nSid && !studentByNormReg.has(nSid)) studentByNormReg.set(nSid, st);
      if (nMail && !studentByNormReg.has(nMail)) studentByNormReg.set(nMail, st);
    }

    // Track unique students per bus from verified transport roster + logged-in student records
    interface BusBucket {
      busNumber: number;
      routeName: string;
      registeredKeys: Set<string>;
      activeKeys: Set<string>;
      presentKeys: Set<string>;
    }

    const busBuckets = new Map<number, BusBucket>();
    const ensureBucket = (busNum: number, routeFallback?: string | null): BusBucket => {
      let bucket = busBuckets.get(busNum);
      if (!bucket) {
        bucket = {
          busNumber: busNum,
          routeName:
            dbRouteByNum.get(busNum) ||
            routeFallback ||
            getBusRouteForCode(busNum),
          registeredKeys: new Set<string>(),
          activeKeys: new Set<string>(),
          presentKeys: new Set<string>(),
        };
        busBuckets.set(busNum, bucket);
      }
      return bucket;
    };

    const primaryBusByStudentId = new Map<string, number>();

    for (const entry of rosterEntries) {
      if (!entry.busNumber) continue;
      const matchedDb = studentByNormReg.get(entry.normReg);
      const bucket = ensureBucket(entry.busNumber, entry.routeName);
      const stableKey = matchedDb ? `db:${matchedDb.id}` : `roster:${entry.normReg}`;
      bucket.registeredKeys.add(stableKey);
      if (!matchedDb || matchedDb.status === "ACTIVE") {
        bucket.activeKeys.add(stableKey);
      }
      if (matchedDb && !primaryBusByStudentId.has(matchedDb.id)) {
        primaryBusByStudentId.set(matchedDb.id, entry.busNumber);
      }
    }

    for (const st of allStudents) {
      const assignedBus = st.bus_number ?? primaryBusByStudentId.get(st.id) ?? null;
      if (!assignedBus) continue;
      if (!primaryBusByStudentId.has(st.id)) {
        primaryBusByStudentId.set(st.id, assignedBus);
      }
      const bucket = ensureBucket(assignedBus);
      const stableKey = `db:${st.id}`;
      bucket.registeredKeys.add(stableKey);
      if (st.status === "ACTIVE") {
        bucket.activeKeys.add(stableKey);
      }
    }

    // Map today's staff-marked bus attendance rows onto each bus
    const globalPresentStudentIds = new Set<string>();
    const allPresentToday = new Set<string>();

    for (const row of (todayAttendance ?? []) as {
      student_id: string;
      status: string;
      bus_id?: string | null;
    }[]) {
      if (row.status !== "PRESENT") continue;
      allPresentToday.add(row.student_id);

      const scannedBusNum = row.bus_id ? busNumById.get(row.bus_id) ?? null : null;
      const homeBusNum = primaryBusByStudentId.get(row.student_id) ?? null;
      const creditedBus = scannedBusNum ?? homeBusNum;

      if (creditedBus) {
        const bucket = ensureBucket(creditedBus);
        bucket.presentKeys.add(`db:${row.student_id}`);
        if (!busNumberFilter || creditedBus === busNumberFilter) {
          globalPresentStudentIds.add(row.student_id);
        }
      } else if (!busNumberFilter) {
        globalPresentStudentIds.add(row.student_id);
      }
    }

    const busStats: BusAttendanceMetric[] = Array.from(busBuckets.values())
      .sort((a, b) => a.busNumber - b.busNumber)
      .map((bucket) => {
        const total = bucket.registeredKeys.size;
        const active = Math.max(bucket.activeKeys.size, bucket.presentKeys.size);
        const present = bucket.presentKeys.size;
        const absent = Math.max(0, active - present);
        const pct =
          active === 0 ? 0 : Math.min(100, Number(((present / active) * 100).toFixed(1)));
        return {
          busNumber: bucket.busNumber,
          busLabel: `Bus ${bucket.busNumber}`,
          routeName: bucket.routeName,
          totalStudents: total,
          activeStudents: active,
          todayPresent: present,
          todayAbsent: absent,
          attendancePct: pct,
        };
      });

    // Global (or filtered bus) KPIs driven by bus-wise transport enrollment & staff attendance
    let totalStudents = 0;
    let activeStudents = 0;
    let todayPresent = 0;

    if (busNumberFilter) {
      const targetBus = busStats.find((b) => b.busNumber === busNumberFilter);
      totalStudents = targetBus?.totalStudents ?? 0;
      activeStudents = targetBus?.activeStudents ?? 0;
      todayPresent = targetBus?.todayPresent ?? 0;
    } else {
      const uniqueRegistered = new Set<string>();
      const uniqueActive = new Set<string>();
      for (const bucket of busBuckets.values()) {
        for (const k of bucket.registeredKeys) uniqueRegistered.add(k);
        for (const k of bucket.activeKeys) uniqueActive.add(k);
      }
      // Also include any active manually-added DB students not tied to a bus yet
      for (const st of allStudents) {
        const stableKey = `db:${st.id}`;
        uniqueRegistered.add(stableKey);
        if (st.status === "ACTIVE") uniqueActive.add(stableKey);
      }
      totalStudents = uniqueRegistered.size;
      activeStudents = Math.max(uniqueActive.size, globalPresentStudentIds.size);
      todayPresent = globalPresentStudentIds.size;
    }

    const todayAbsent = Math.max(0, activeStudents - todayPresent);
    const todayPercentage =
      activeStudents === 0
        ? 0
        : Math.min(100, Number(((todayPresent / activeStudents) * 100).toFixed(1)));

    // Keep departmentStats for compatibility with shared types
    const departmentStats = (departments ?? []).map((dept) => {
      const deptStudents = allStudents.filter((s) => s.department_id === dept.id);
      const deptActive = deptStudents.filter((s) => s.status === "ACTIVE");
      const deptPresent = deptActive.filter((s) => allPresentToday.has(s.id)).length;
      const pct =
        deptActive.length === 0
          ? 0
          : Number(((deptPresent / deptActive.length) * 100).toFixed(1));
      return {
        id: dept.id,
        code: dept.code,
        name: dept.name,
        totalStudents: deptStudents.length,
        activeStudents: deptActive.length,
        todayPresent: deptPresent,
        attendancePct: pct,
      };
    });

    // Monthly trends (filtered by busNumberFilter when requested)
    const monthlyAgg = Array.from({ length: 12 }, (_, i) => ({
      month: MONTH_NAMES[i].slice(0, 3),
      presentCount: 0,
      absentCount: 0,
      attendancePct: 0,
    }));

    for (const row of (yearAttendance ?? []) as {
      attendance_date: string;
      status: string;
      student_id: string;
      bus_id?: string | null;
    }[]) {
      if (busNumberFilter) {
        const rowBus =
          (row.bus_id ? busNumById.get(row.bus_id) ?? null : null) ??
          primaryBusByStudentId.get(row.student_id) ??
          null;
        if (rowBus !== busNumberFilter) continue;
      }
      const monthIdx = Number(row.attendance_date.slice(5, 7)) - 1;
      if (monthIdx < 0 || monthIdx > 11) continue;
      if (row.status === "PRESENT") monthlyAgg[monthIdx].presentCount += 1;
      if (row.status === "ABSENT") monthlyAgg[monthIdx].absentCount += 1;
    }

    for (const m of monthlyAgg) {
      const total = m.presentCount + m.absentCount;
      m.attendancePct =
        total === 0 ? 0 : Number(((m.presentCount / total) * 100).toFixed(1));
    }

    return {
      todayDate,
      totalStudents,
      activeStudents,
      todayPresent,
      todayAbsent,
      todayPercentage,
      buses: busStats,
      departments: departmentStats,
      monthlyTrends: monthlyAgg,
      recentRegistrations: (recentRegs ?? []).map((r) => {
        const dept = r.departments as unknown as { code: string } | null;
        return {
          id: r.id,
          student_id: r.student_id,
          full_name: r.full_name,
          roll_number: r.roll_number,
          department_code: dept?.code ?? "—",
          year: r.year,
          section: r.section,
          status: r.status,
          created_at: r.created_at,
        };
      }),
      recentScans: (recentScans ?? []).map((s) => {
        const stu = s.students as unknown as { full_name: string; student_id: string } | null;
        return {
          id: s.id,
          barcode_value: s.barcode_value,
          result: s.result,
          failure_reason: s.failure_reason,
          scanned_at: s.scanned_at,
          student_name: stu?.full_name ?? null,
          student_code: stu?.student_id ?? null,
        };
      }),
      recentAttendance: (recentAtt ?? []).map((a) => {
        const stu = a.students as unknown as {
          full_name: string;
          student_id: string;
          roll_number: string;
          departments: { code: string } | null;
        } | null;
        const sess = a.attendance_sessions as unknown as { name: string } | null;
        return {
          id: a.id,
          attendance_date: a.attendance_date,
          marked_at: a.marked_at,
          status: a.status,
          source: a.source,
          student_name: stu?.full_name ?? "Unknown",
          student_code: stu?.student_id ?? "—",
          roll_number: stu?.roll_number ?? "—",
          department_code: stu?.departments?.code ?? "—",
          session_name: sess?.name ?? "Daily",
        };
      }),
    };
  });
}
