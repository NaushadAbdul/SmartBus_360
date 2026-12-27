import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import transportRosterRaw from "@/data/transport-roster.json";
import { isInstitutionalStudentEmail } from "@/lib/validators/schemas";

export interface TransportRosterEntry {
  regNo: string;
  normReg: string;
  fullName: string;
  busNumber: number | null;
  routeName: string | null;
  stopName: string | null;
}

const STATIC_ROSTER = transportRosterRaw as TransportRosterEntry[];
const ROSTER_BY_NORM_REG = new Map<string, TransportRosterEntry>();

for (const entry of STATIC_ROSTER) {
  if (entry.normReg && !ROSTER_BY_NORM_REG.has(entry.normReg)) {
    ROSTER_BY_NORM_REG.set(entry.normReg, entry);
  }
}

export function normalizeRegNo(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function extractNormRegFromEmail(email: string): string {
  const localPart = email.trim().split("@")[0] || "";
  return normalizeRegNo(localPart);
}

export function getAllStaticTransportRoster(): TransportRosterEntry[] {
  return STATIC_ROSTER;
}

export function lookupStaticTransportStudentByEmail(
  email: string
): TransportRosterEntry | null {
  const normalizedEmail = email.trim().toLowerCase();
  if (!isInstitutionalStudentEmail(normalizedEmail)) return null;
  const norm = extractNormRegFromEmail(normalizedEmail);
  if (!norm) return null;
  return ROSTER_BY_NORM_REG.get(norm) ?? null;
}

export type TransportCheckResult =
  | { enrolled: true; entry: TransportRosterEntry }
  | { enrolled: false; reason: "not-in-transport-roster" | "transport-disabled" };

/**
 * Checks whether a student (@amritasai.org.in) is enrolled in the college transport roster.
 * Uses PostgreSQL `public.transport_roster` when populated (migration 008), and falls back
 * seamlessly to the verified Excel roster dataset before migration 008 is executed.
 */
export async function findEnrolledTransportStudent(
  supabaseClient: SupabaseClient,
  email: string
): Promise<TransportCheckResult> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!isInstitutionalStudentEmail(normalizedEmail)) {
    return { enrolled: false, reason: "not-in-transport-roster" };
  }

  const norm = extractNormRegFromEmail(normalizedEmail);
  if (!norm) {
    return { enrolled: false, reason: "not-in-transport-roster" };
  }

  // Try PostgreSQL transport_roster table first
  const { data: row, error } = await supabaseClient
    .from("transport_roster")
    .select("reg_no, norm_reg, full_name, bus_number, route_name, stop_name, is_active")
    .eq("norm_reg", norm)
    .maybeSingle();

  if (!error) {
    if (row) {
      if (!row.is_active) {
        return { enrolled: false, reason: "transport-disabled" };
      }
      return {
        enrolled: true,
        entry: {
          regNo: row.reg_no,
          normReg: row.norm_reg,
          fullName: row.full_name,
          busNumber: row.bus_number,
          routeName: row.route_name,
          stopName: row.stop_name,
        },
      };
    }

    // Check if the table actually has any seeded rows; if empty, fall back to static Excel JSON
    const { count } = await supabaseClient
      .from("transport_roster")
      .select("id", { count: "exact", head: true })
      .limit(1);

    if (count && count > 0) {
      return { enrolled: false, reason: "not-in-transport-roster" };
    }
  }

  // Fallback before migration 008 is run or seeded
  const staticMatch = ROSTER_BY_NORM_REG.get(norm);
  if (staticMatch) {
    return { enrolled: true, entry: staticMatch };
  }

  return { enrolled: false, reason: "not-in-transport-roster" };
}
