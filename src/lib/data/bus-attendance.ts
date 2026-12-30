import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getAllStaticTransportRoster,
  normalizeRegNo,
  type TransportRosterEntry,
} from "@/lib/auth/transport-roster";
import {
  getDayOfWeekFromDateStr,
  getISTDateString,
  getISTTimeString,
} from "@/lib/utils/ist-date";
import { getCollegeSettings } from "@/lib/data/settings";
import { evaluateSessionSlotClosedState } from "@/lib/utils/barcode-schedule";
import type { AttendanceSession, BusTripStatus } from "@/types/database";

export interface BusDirectorySummary {
  busNumber: number;
  busLabel: string;
  routeName: string;
  enrolledCount: number;
  busId: string | null;
  tripStatus: BusTripStatus | null;
  driverName: string | null;
  driverPhone: string | null;
  capacity: number;
}

export interface BusAttendanceSheetRow {
  sno: number;
  regNo: string;
  normReg: string;
  fullName: string;
  stopName: string | null;
  routeName: string | null;
  studentUuid: string | null;
  photoUrl: string | null;
  phone: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  year: number | null;
  semester: number | null;
  section: string | null;
  hasPortalAccount: boolean;
  morningStatus: "PRESENT" | "ABSENT" | "PENDING";
  morningMarkedAt: string | null;
  eveningStatus: "PRESENT" | "ABSENT" | "PENDING";
  eveningMarkedAt: string | null;
  overallStatus: "PRESENT" | "ABSENT" | "PENDING";
  boardedSelectedBus: boolean;
  scannedBusNumber: number | null;
  isRosteredOnBus: boolean;
}

export interface BusAttendanceSheetData {
  busNumber: number;
  busLabel: string;
  routeName: string;
  dateIST: string;
  busId: string | null;
  tripStatus: BusTripStatus | null;
  driverName: string | null;
  driverPhone: string | null;
  capacity: number;
  rows: BusAttendanceSheetRow[];
  summary: {
    totalEnrolled: number;
    boardedGuestCount: number;
    morningPresent: number;
    morningAbsent: number;
    eveningPresent: number;
    eveningAbsent: number;
    presentToday: number;
    absentToday: number;
    pendingToday: number;
    absentOrPending: number;
    attendancePct: number;
  };
}

export async function loadRosterEntries(busNumber?: number): Promise<TransportRosterEntry[]> {
  const admin = createSupabaseAdminClient();
  const PAGE_SIZE = 1000;
  const collected: {
    reg_no: string;
    norm_reg: string;
    full_name: string;
    bus_number: number | null;
    route_name: string | null;
    stop_name: string | null;
  }[] = [];
  let queryFailed = false;

  for (let from = 0; ; from += PAGE_SIZE) {
    let query = admin
      .from("transport_roster")
      .select("reg_no, norm_reg, full_name, bus_number, route_name, stop_name, is_active")
      .eq("is_active", true)
      .order("reg_no", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (busNumber !== undefined) {
      query = query.eq("bus_number", busNumber);
    }

    const { data, error } = await query;
    if (error) {
      queryFailed = true;
      break;
    }
    if (data && data.length > 0) {
      collected.push(...data);
    }
    if (!data || data.length < PAGE_SIZE) {
      break;
    }
  }

  if (!queryFailed) {
    if (collected.length > 0) {
      return collected.map((r) => ({
        regNo: r.reg_no,
        normReg: r.norm_reg,
        fullName: r.full_name,
        busNumber: r.bus_number,
        routeName: r.route_name,
        stopName: r.stop_name,
      }));
    }
    if (busNumber !== undefined) {
      const { count } = await admin
        .from("transport_roster")
        .select("id", { count: "exact", head: true })
        .limit(1);
      if (count && count > 0) {
        return [];
      }
    }
  }

  const staticAll = getAllStaticTransportRoster();
  return busNumber === undefined
    ? staticAll
    : staticAll.filter((r) => r.busNumber === busNumber);
}

function parseBusCodeFromLabel(busNumberLabel?: string | null, busCode?: number | null): number | null {
  if (busCode && busCode > 0) return busCode;
  if (!busNumberLabel) return null;
  const m = /(\d+)/.exec(busNumberLabel);
  return m ? Number(m[1]) : null;
}

export async function getBusDirectorySummaries(): Promise<BusDirectorySummary[]> {
  const admin = createSupabaseAdminClient();
  const [rosterEntries, { data: dbBuses }] = await Promise.all([
    loadRosterEntries(),
    admin
      .from("buses")
      .select("id, bus_number, bus_code, route_name, driver_name, driver_phone, capacity, trip_status")
      .eq("is_active", true)
      .then((res) =>
        res.error && /column .* does not exist/i.test(res.error.message || "")
          ? admin
              .from("buses")
              .select("id, bus_number, route_name, driver_name, driver_phone, trip_status")
              .eq("is_active", true)
          : res
      ),
  ]);

  const dbByNum = new Map<
    number,
    {
      id: string;
      route_name: string | null;
      driver_name: string | null;
      driver_phone: string | null;
      capacity?: number;
      trip_status: BusTripStatus;
    }
  >();

  for (const b of (dbBuses ?? []) as {
    id: string;
    bus_number: string;
    bus_code?: number | null;
    route_name: string | null;
    driver_name: string | null;
    driver_phone: string | null;
    capacity?: number;
    trip_status: BusTripStatus;
  }[]) {
    const num = parseBusCodeFromLabel(b.bus_number, b.bus_code);
    if (num) dbByNum.set(num, b);
  }

  const byBus = new Map<number, { routeName: string; count: number }>();
  for (const entry of rosterEntries) {
    if (!entry.busNumber) continue;
    const prev = byBus.get(entry.busNumber);
    if (prev) {
      prev.count += 1;
    } else {
      byBus.set(entry.busNumber, {
        routeName: entry.routeName || `Route ${entry.busNumber}`,
        count: 1,
      });
    }
  }

  for (const [num, dbBus] of dbByNum.entries()) {
    if (!byBus.has(num)) {
      byBus.set(num, {
        routeName: dbBus.route_name || `Route ${num}`,
        count: 0,
      });
    }
  }

  return Array.from(byBus.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([num, meta]) => {
      const dbBus = dbByNum.get(num);
      return {
        busNumber: num,
        busLabel: `BUS-${String(num).padStart(2, "0")}`,
        routeName: meta.routeName || dbBus?.route_name || `Bus ${num} Route`,
        enrolledCount: meta.count,
        busId: dbBus?.id ?? null,
        tripStatus: dbBus?.trip_status ?? null,
        driverName: dbBus?.driver_name ?? null,
        driverPhone: dbBus?.driver_phone ?? null,
        capacity: dbBus?.capacity ?? 50,
      };
    });
}

export async function getIndividualBusAttendanceSheet(params: {
  busNumber: number;
  dateIST?: string;
}): Promise<BusAttendanceSheetData> {
  const admin = createSupabaseAdminClient();
  const dateIST = params.dateIST || getISTDateString();
  const busNumber = params.busNumber;
  const busLabel = `BUS-${String(busNumber).padStart(2, "0")}`;

  const [
    rosterForBus,
    { data: dbBuses },
    { data: sessionRows },
    collegeSettings,
    { data: calDay },
    { data: campusDateScans },
  ] = await Promise.all([
    loadRosterEntries(busNumber),
    admin
      .from("buses")
      .select(
        "id, bus_number, bus_code, route_name, driver_name, driver_phone, capacity, trip_status"
      )
      .eq("is_active", true)
      .then((res) =>
        res.error && /column .* does not exist/i.test(res.error.message || "")
          ? admin
              .from("buses")
              .select("id, bus_number, route_name, driver_name, driver_phone, trip_status")
              .eq("is_active", true)
          : res
      ),
    admin.from("attendance_sessions").select("*").eq("is_active", true).order("sort_order"),
    getCollegeSettings(),
    admin
      .from("academic_calendar")
      .select("day_type, is_finalized")
      .eq("calendar_date", dateIST)
      .maybeSingle(),
    admin
      .from("attendance")
      .select("session_id, status")
      .eq("attendance_date", dateIST)
      .eq("status", "PRESENT")
      .range(0, 1999),
  ]);

  // Paginate active DB students so >1,000 students load completely
  type DbStudentRow = {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    email: string;
    phone: string;
    photo_url: string | null;
    year: number;
    semester: number;
    section: string;
    bus_number?: number | null;
    bus_route?: string | null;
    bus_stop?: string | null;
    department: { code: string; name: string } | null;
  };
  const dbStudents: DbStudentRow[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await admin
      .from("students")
      .select(
        "id, student_id, full_name, roll_number, email, phone, photo_url, year, semester, section, bus_number, bus_route, bus_stop, department:departments(code, name)"
      )
      .eq("status", "ACTIVE")
      .range(from, from + 999)
      .then((r) =>
        r.error && /column .* does not exist/i.test(r.error.message || "")
          ? admin
              .from("students")
              .select(
                "id, student_id, full_name, roll_number, email, phone, photo_url, year, semester, section, department:departments(code, name)"
              )
              .eq("status", "ACTIVE")
              .range(from, from + 999)
          : r
      );
    const batch = (res.data ?? []) as unknown as DbStudentRow[];
    if (batch.length > 0) dbStudents.push(...batch);
    if (batch.length < 1000) break;
  }

  const typedBuses = (dbBuses ?? []) as {
    id: string;
    bus_number: string;
    bus_code?: number | null;
    route_name: string | null;
    driver_name: string | null;
    driver_phone: string | null;
    capacity?: number;
    trip_status: BusTripStatus;
  }[];

  const busNumById = new Map<string, number>();
  let targetDbBus: (typeof typedBuses)[number] | null = null;
  for (const b of typedBuses) {
    const parsed = parseBusCodeFromLabel(b.bus_number, b.bus_code);
    if (parsed) {
      busNumById.set(b.id, parsed);
      if (parsed === busNumber) targetDbBus = b;
    }
  }

  const sessions = (sessionRows ?? []) as AttendanceSession[];
  const morningSessionIds = new Set<string>();
  const eveningSessionIds = new Set<string>();
  for (const s of sessions) {
    const code = s.code.toUpperCase();
    const name = s.name.toLowerCase();
    if (code === "EVENING" || code === "AFTERNOON" || /evening|afternoon/.test(name)) {
      eveningSessionIds.add(s.id);
    } else {
      // MORNING, DAILY, or any morning-named session
      morningSessionIds.add(s.id);
    }
  }

  interface DbStudentLite {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    email: string;
    phone: string;
    photo_url: string | null;
    year: number;
    semester: number;
    section: string;
    bus_number?: number | null;
    bus_route?: string | null;
    bus_stop?: string | null;
    department: { code: string; name: string } | null;
  }

  const studentById = new Map<string, DbStudentLite>();
  const studentByNormReg = new Map<string, DbStudentLite>();
  for (const st of (dbStudents ?? []) as unknown as DbStudentLite[]) {
    studentById.set(st.id, st);
    const nRoll = normalizeRegNo(st.roll_number || "");
    const nSid = normalizeRegNo(st.student_id || "");
    const nMail = normalizeRegNo((st.email || "").split("@")[0] || "");
    if (nRoll) studentByNormReg.set(nRoll, st);
    if (nSid && !studentByNormReg.has(nSid)) studentByNormReg.set(nSid, st);
    if (nMail && !studentByNormReg.has(nMail)) studentByNormReg.set(nMail, st);
  }

  // Fetch today's attendance records for students on this bus OR tagged with this bus_id
  const matchedStudentIds = new Set<string>();
  for (const entry of rosterForBus) {
    const st = studentByNormReg.get(entry.normReg);
    if (st) matchedStudentIds.add(st.id);
  }
  for (const st of studentById.values()) {
    if (st.bus_number === busNumber) {
      matchedStudentIds.add(st.id);
    }
  }

  const [byStudentRes, byBusRes] = await Promise.all([
    matchedStudentIds.size > 0
      ? admin
          .from("attendance")
          .select("id, student_id, session_id, status, marked_at, bus_id")
          .eq("attendance_date", dateIST)
          .in("student_id", Array.from(matchedStudentIds))
      : Promise.resolve({ data: [] as unknown[], error: null }),
    targetDbBus
      ? admin
          .from("attendance")
          .select("id, student_id, session_id, status, marked_at, bus_id")
          .eq("attendance_date", dateIST)
          .eq("bus_id", targetDbBus.id)
      : Promise.resolve({ data: [] as unknown[], error: null }),
  ]);

  type AttEntry = {
    id: string;
    student_id: string;
    session_id: string;
    status: "PRESENT" | "ABSENT";
    marked_at: string;
    bus_id: string | null;
  };

  const attByStudent = new Map<string, AttEntry[]>();
  const guestStudentIds = new Set<string>();

  const combineRows = (rows: unknown[] | null | undefined, fromGuestBus: boolean) => {
    for (const r of (rows ?? []) as AttEntry[]) {
      const arr = attByStudent.get(r.student_id) ?? [];
      if (!arr.some((x) => x.id === r.id)) {
        arr.push(r);
        attByStudent.set(r.student_id, arr);
      }
      if (fromGuestBus && !matchedStudentIds.has(r.student_id)) {
        guestStudentIds.add(r.student_id);
      }
    }
  };

  combineRows(byStudentRes.data, false);
  combineRows(byBusRes.data, true);

  // Merge rostered entries + any manually assigned bus students + any guest bus boarders today
  const seenNorm = new Set<string>();
  const finalEntries: {
    roster: TransportRosterEntry;
    dbStudent: DbStudentLite | null;
    isRostered: boolean;
  }[] = [];

  for (const entry of rosterForBus) {
    if (seenNorm.has(entry.normReg)) continue;
    seenNorm.add(entry.normReg);
    finalEntries.push({
      roster: entry,
      dbStudent: studentByNormReg.get(entry.normReg) ?? null,
      isRostered: true,
    });
  }

  for (const st of studentById.values()) {
    if (st.bus_number === busNumber) {
      const nr = normalizeRegNo(st.roll_number || st.student_id);
      if (!seenNorm.has(nr)) {
        seenNorm.add(nr);
        finalEntries.push({
          roster: {
            regNo: st.roll_number || st.student_id,
            normReg: nr,
            fullName: st.full_name,
            busNumber,
            routeName: st.bus_route ?? targetDbBus?.route_name ?? null,
            stopName: st.bus_stop ?? null,
          },
          dbStudent: st,
          isRostered: true,
        });
      }
    }
  }

  for (const gId of guestStudentIds) {
    const st = studentById.get(gId);
    if (!st) continue;
    const nr = normalizeRegNo(st.roll_number || st.student_id);
    if (!seenNorm.has(nr)) {
      seenNorm.add(nr);
      finalEntries.push({
        roster: {
          regNo: st.roll_number || st.student_id,
          normReg: nr,
          fullName: st.full_name,
          busNumber: st.bus_number ?? busNumber,
          routeName: st.bus_route ?? "Switched Bus Boarding",
          stopName: st.bus_stop ?? null,
        },
        dbStudent: st,
        isRostered: false,
      });
    }
  }

  const holidayTypes = new Set([
    "WEEKLY_HOLIDAY",
    "PUBLIC_HOLIDAY",
    "COLLEGE_HOLIDAY",
  ]);
  const weeklyHolidays = collegeSettings?.weekly_holidays ?? [0];
  const isHolidayDate = calDay
    ? holidayTypes.has(calDay.day_type)
    : weeklyHolidays.includes(getDayOfWeekFromDateStr(dateIST));

  let hasMorningCampusScans = false;
  let hasEveningCampusScans = false;
  for (const sc of campusDateScans ?? []) {
    if (eveningSessionIds.has(sc.session_id)) {
      hasEveningCampusScans = true;
    } else if (morningSessionIds.has(sc.session_id)) {
      hasMorningCampusScans = true;
    }
  }

  const slotState = evaluateSessionSlotClosedState(collegeSettings, dateIST, {
    hasMorningScans: hasMorningCampusScans,
    hasEveningScans: hasEveningCampusScans,
  });

  const autoMarkMorningAbsent =
    (!isHolidayDate && slotState.morningEnded) || Boolean(calDay?.is_finalized && !isHolidayDate);
  const autoMarkEveningAbsent =
    (!isHolidayDate && slotState.eveningEnded) || Boolean(calDay?.is_finalized && !isHolidayDate);

  let morningPresent = 0;
  let morningAbsent = 0;
  let eveningPresent = 0;
  let eveningAbsent = 0;
  let presentToday = 0;
  let absentToday = 0;
  let pendingToday = 0;
  let boardedGuestCount = 0;

  const rows: BusAttendanceSheetRow[] = finalEntries.map((item, idx) => {
    const st = item.dbStudent;
    const atts = st ? attByStudent.get(st.id) ?? [] : [];

    let morningStatus: "PRESENT" | "ABSENT" | "PENDING" = "PENDING";
    let morningMarkedAt: string | null = null;
    let eveningStatus: "PRESENT" | "ABSENT" | "PENDING" = "PENDING";
    let eveningMarkedAt: string | null = null;
    let scannedBusNumber: number | null = null;
    let boardedSelectedBus = false;

    for (const a of atts) {
      if (a.bus_id) {
        const bNum = busNumById.get(a.bus_id) ?? null;
        if (bNum) scannedBusNumber = bNum;
        if (targetDbBus && a.bus_id === targetDbBus.id && a.status === "PRESENT") {
          boardedSelectedBus = true;
        }
      }
      if (eveningSessionIds.has(a.session_id)) {
        eveningStatus = a.status;
        eveningMarkedAt = getISTTimeString(new Date(a.marked_at));
      } else if (morningSessionIds.has(a.session_id) || morningStatus === "PENDING") {
        morningStatus = a.status;
        morningMarkedAt = getISTTimeString(new Date(a.marked_at));
      }
    }

    if (morningStatus === "PENDING" && autoMarkMorningAbsent) {
      morningStatus = "ABSENT";
    }
    if (eveningStatus === "PENDING" && autoMarkEveningAbsent) {
      eveningStatus = "ABSENT";
    }

    const overallStatus: "PRESENT" | "ABSENT" | "PENDING" =
      morningStatus === "PRESENT" || eveningStatus === "PRESENT"
        ? "PRESENT"
        : morningStatus === "ABSENT" || eveningStatus === "ABSENT"
          ? "ABSENT"
          : "PENDING";

    if (morningStatus === "PRESENT") morningPresent += 1;
    else if (morningStatus === "ABSENT") morningAbsent += 1;
    if (eveningStatus === "PRESENT") eveningPresent += 1;
    else if (eveningStatus === "ABSENT") eveningAbsent += 1;

    if (overallStatus === "PRESENT") presentToday += 1;
    else if (overallStatus === "ABSENT") absentToday += 1;
    else pendingToday += 1;

    if (!item.isRostered) boardedGuestCount += 1;

    return {
      sno: idx + 1,
      regNo: st?.roll_number || item.roster.regNo,
      normReg: item.roster.normReg,
      fullName: st?.full_name || item.roster.fullName,
      stopName: st?.bus_stop || item.roster.stopName || null,
      routeName: st?.bus_route || item.roster.routeName || null,
      studentUuid: st?.id ?? null,
      photoUrl: st?.photo_url ?? null,
      phone: st?.phone && st.phone !== "Not provided" ? st.phone : null,
      departmentCode: st?.department?.code ?? null,
      departmentName: st?.department?.name ?? null,
      year: st?.year ?? null,
      semester: st?.semester ?? null,
      section: st?.section ?? null,
      hasPortalAccount: Boolean(st),
      morningStatus,
      morningMarkedAt,
      eveningStatus,
      eveningMarkedAt,
      overallStatus,
      boardedSelectedBus,
      scannedBusNumber,
      isRosteredOnBus: item.isRostered,
    };
  });

  const totalRostered = rows.filter((r) => r.isRosteredOnBus).length;
  const absentOrPending = Math.max(0, rows.length - presentToday);
  const attendancePct =
    rows.length > 0 ? Math.round((presentToday / rows.length) * 100) : 0;

  return {
    busNumber,
    busLabel,
    routeName:
      targetDbBus?.route_name ||
      rosterForBus.find((r) => r.routeName)?.routeName ||
      `Bus ${busNumber} Route`,
    dateIST,
    busId: targetDbBus?.id ?? null,
    tripStatus: targetDbBus?.trip_status ?? null,
    driverName: targetDbBus?.driver_name ?? null,
    driverPhone: targetDbBus?.driver_phone ?? null,
    capacity: targetDbBus?.capacity ?? 50,
    rows,
    summary: {
      totalEnrolled: totalRostered,
      boardedGuestCount,
      morningPresent,
      morningAbsent,
      eveningPresent,
      eveningAbsent,
      presentToday,
      absentToday,
      pendingToday,
      absentOrPending,
      attendancePct,
    },
  };
}
