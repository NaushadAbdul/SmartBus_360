export const COLLEGE_CAMPUS = {
  name: "Amrita Sai Institute of Science & Technology",
  place: "Paritala, Vijayawada",
  lat: 16.6135,
  lng: 80.4255,
} as const;

export const ROSTER_BUS_ROUTES: Readonly<Record<number, string>> = {
  3: "Bus 3 — KESARAPALLI",
  4: "Bus 4 — Paritala",
  7: "Bus 7 — Gattu Bhimavaram",
  8: "Bus 8 — VEMULAPALLI",
  12: "Bus 12 — VELADIKOTHAPALEM",
  13: "Bus 13 — Ganginenipalem",
  14: "Bus 14 — Sivapuram",
  15: "Bus 15 — Vatsavai",
  16: "Bus 16 — KONDAPALLI",
  17: "Bus 17 — Nunna",
  18: "Bus 18 — BADRI RAJ PALEM",
  19: "Bus 19 — VUYYURU",
  20: "Bus 20 — CHANDRALA",
  21: "Bus 21 — SWATHI CENTER",
  22: "Bus 22 — Gottumukkala",
  23: "Bus 23 — NUTHAKKI",
  24: "Bus 24 — GANAPAVARAM",
  25: "Bus 25 — Cherukumapalem",
  26: "Bus 26 — Thulluru Route",
  27: "Bus 27 — Jayanthi",
  28: "Bus 28 — PEDDAPURAM",
  29: "Bus 29 — ROUTE: THAKKELAPADU",
  30: "Bus 30 — MANGALAGIRI",
  31: "Bus 31 — TENALI",
  32: "Bus 32 — KONDAPETA",
  33: "Bus 33 — PANJACENTER",
} as const;

export const CAMPUS_BUS_CORRIDORS: readonly string[] = Object.keys(ROSTER_BUS_ROUTES)
  .map(Number)
  .sort((a, b) => a - b)
  .map((num) => ROSTER_BUS_ROUTES[num]);

const LEGACY_GUESSED_CORRIDORS = new Set<string>([
  "Nandigama → Paritala College",
  "Jaggayyapeta → Paritala College",
  "Chilakallu → Paritala College",
  "Gollapudi → Paritala College",
  "Ibrahimpatnam → Gollapudi → College",
  "Bhavanipuram → Paritala College",
  "Singh Nagar → Paritala College",
  "Chittinagar → Paritala College",
  "Mangalagiri → Paritala College",
]);

export function isLegacyGuessedCorridor(routeName?: string | null): boolean {
  if (!routeName) return false;
  return LEGACY_GUESSED_CORRIDORS.has(routeName.trim());
}

export function getBusRouteForCode(
  busCode: number | null | undefined,
  dbRouteName?: string | null
): string {
  const trimmed = dbRouteName?.trim();
  if (trimmed && !isLegacyGuessedCorridor(trimmed)) {
    return trimmed;
  }
  if (busCode && ROSTER_BUS_ROUTES[busCode]) {
    return ROSTER_BUS_ROUTES[busCode];
  }
  if (busCode) {
    return `Bus ${busCode} — College Route`;
  }
  return CAMPUS_BUS_CORRIDORS[0];
}

export function parseBusCodeFromRouteLabel(routeLabel?: string | null): number | null {
  if (!routeLabel) return null;
  const match = /^Bus\s+(\d+)\b/i.exec(routeLabel.trim());
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num >= 1 && num <= 33 ? num : null;
}

export function parseBusCodeFromLabel(
  busNumberLabel?: string | null,
  busCode?: number | null
): number | null {
  if (busCode && busCode >= 1 && busCode <= 33) return busCode;
  if (!busNumberLabel) return null;
  const match = /(\d+)/.exec(busNumberLabel);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num >= 1 && num <= 33 ? num : null;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function estimateEtaMinutes(distanceKm: number, speedKmh?: number | null): number {
  // Use current bus speed if moving (> 8 km/h), otherwise assume 28 km/h urban college bus average
  const effectiveSpeed = speedKmh && speedKmh >= 8 ? Math.min(speedKmh, 70) : 28;
  return Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));
}

export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function getSignalAgeSeconds(updatedAt: string | null | undefined): number | null {
  if (!updatedAt) return null;
  const ms = Date.now() - new Date(updatedAt).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor(ms / 1000));
}
