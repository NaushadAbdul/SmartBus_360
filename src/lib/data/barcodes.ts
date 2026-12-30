import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getAllStaticTransportRoster,
  normalizeRegNo,
  type TransportRosterEntry,
} from "@/lib/auth/transport-roster";
import { getBusRouteForCode } from "@/lib/utils/geo";

export interface RawBarcodeRecord {
  id: string;
  student_id: string;
  barcode_value: string;
  barcode_format: string;
  status: "ACTIVE" | "REVOKED";
  created_at: string;
  student: {
    id: string;
    student_id: string;
    full_name: string;
    roll_number: string;
    year: number;
    section: string;
    status: string;
    photo_url?: string | null;
    bus_number?: number | null;
    bus_route?: string | null;
    bus_stop?: string | null;
    department: { code: string; name: string } | null;
  } | null;
}

export interface EnrichedBarcodeItem extends RawBarcodeRecord {
  bus_number: number | null;
  bus_route: string | null;
  bus_stop: string | null;
}

export async function selectBarcodesWithStudent(
  admin: SupabaseClient,
  options?: { statusFilter?: string; from?: number; to?: number }
): Promise<{
  data: RawBarcodeRecord[];
  count: number | null;
  error: { message: string } | null;
}> {
  const buildQuery = (cols: string) => {
    let q = admin
      .from("barcodes")
      .select(cols, { count: "exact" })
      .order("created_at", { ascending: false });

    if (options?.statusFilter === "ACTIVE" || options?.statusFilter === "REVOKED") {
      q = q.eq("status", options.statusFilter);
    }
    if (options?.from !== undefined && options?.to !== undefined) {
      q = q.range(options.from, options.to);
    }
    return q;
  };

  const fullCols = `
    *,
    student:students(
      id, student_id, full_name, roll_number, year, section, status, photo_url,
      bus_number, bus_route, bus_stop,
      department:departments(code, name)
    )
  `;

  let res = await buildQuery(fullCols);
  if (res.error && /column .* does not exist/i.test(res.error.message || "")) {
    const legacyCols = `
      *,
      student:students(
        id, student_id, full_name, roll_number, year, section, status, photo_url,
        department:departments(code, name)
      )
    `;
    res = await buildQuery(legacyCols);
  }

  return {
    data: (res.data ?? []) as unknown as RawBarcodeRecord[],
    count: res.count ?? null,
    error: res.error ? { message: res.error.message } : null,
  };
}

export async function enrichBarcodesWithBusInfo(
  admin: SupabaseClient,
  records: RawBarcodeRecord[]
): Promise<EnrichedBarcodeItem[]> {
  const rosterByNorm = new Map<string, TransportRosterEntry>();
  const PAGE_SIZE = 1000;
  let dbRoster: {
    reg_no: string;
    norm_reg: string;
    full_name: string;
    bus_number: number | null;
    route_name: string | null;
    stop_name: string | null;
  }[] = [];
  let rosterErr = false;

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("transport_roster")
      .select("reg_no, norm_reg, full_name, bus_number, route_name, stop_name")
      .eq("is_active", true)
      .order("reg_no", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      rosterErr = true;
      break;
    }
    if (data && data.length > 0) {
      dbRoster = dbRoster.concat(data);
    }
    if (!data || data.length < PAGE_SIZE) {
      break;
    }
  }

  if (!rosterErr && dbRoster.length > 0) {
    for (const r of dbRoster) {
      if (r.norm_reg) {
        rosterByNorm.set(r.norm_reg, {
          regNo: r.reg_no,
          normReg: r.norm_reg,
          fullName: r.full_name,
          busNumber: r.bus_number,
          routeName: r.route_name,
          stopName: r.stop_name,
        });
      }
    }
  } else {
    for (const r of getAllStaticTransportRoster()) {
      if (r.normReg) {
        rosterByNorm.set(r.normReg, r);
      }
    }
  }

  return records.map((item) => {
    const st = item.student;
    const normByRoll = st?.roll_number ? normalizeRegNo(st.roll_number) : "";
    const normById = st?.student_id ? normalizeRegNo(st.student_id) : "";
    const rosterMatch =
      (normByRoll ? rosterByNorm.get(normByRoll) : undefined) ??
      (normById ? rosterByNorm.get(normById) : undefined) ??
      null;

    const busNumber = st?.bus_number ?? rosterMatch?.busNumber ?? null;
    const busRoute = busNumber
      ? getBusRouteForCode(busNumber, st?.bus_route ?? rosterMatch?.routeName)
      : null;
    const busStop = st?.bus_stop ?? rosterMatch?.stopName ?? null;

    return {
      ...item,
      bus_number: busNumber,
      bus_route: busRoute,
      bus_stop: busStop,
    };
  });
}
