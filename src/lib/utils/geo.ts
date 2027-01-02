export const COLLEGE_CAMPUS = {
  name: "Amrita Sai Institute of Science and Technology",
  place: "Gani Atukuru Road, Bathinapadu, Paritala, Vijayawada, AP 521180",
  lat: 16.6414364,
  lng: 80.4012812,
  googleMapsUrl: "https://maps.app.goo.gl/8AtebPnSWBiopRYd6",
} as const;

export const ROSTER_BUS_ORIGIN_COORDS: Readonly<
  Record<number, { label: string; lat: number; lng: number }>
> = {
  3: { label: "KESARAPALLI", lat: 16.5208, lng: 80.777 },
  4: { label: "Paritala", lat: 16.659, lng: 80.4093 },
  7: { label: "Gattu Bhimavaram (Nandigama)", lat: 16.7717, lng: 80.2856 },
  8: { label: "VEMULAPALLI", lat: 16.633, lng: 80.346 },
  12: { label: "VELADIKOTHAPALEM", lat: 16.6323, lng: 80.2315 },
  13: { label: "Ganginenipalem", lat: 16.7552, lng: 80.5216 },
  14: { label: "Sivapuram", lat: 16.715, lng: 80.365 },
  15: { label: "Vatsavai", lat: 16.8176, lng: 80.3798 },
  16: { label: "KONDAPALLI", lat: 16.6183, lng: 80.5411 },
  17: { label: "Nunna", lat: 16.5763, lng: 80.6854 },
  18: { label: "BADRI RAJ PALEM", lat: 16.495, lng: 80.665 },
  19: { label: "VUYYURU", lat: 16.3667, lng: 80.85 },
  20: { label: "CHANDRALA", lat: 16.7625, lng: 80.64 },
  21: { label: "SWATHI CENTER", lat: 16.5283, lng: 80.5956 },
  22: { label: "Gottumukkala", lat: 16.6961, lng: 80.4122 },
  23: { label: "NUTHAKKI", lat: 16.4124, lng: 80.6424 },
  24: { label: "GANAPAVARAM", lat: 16.525, lng: 80.585 },
  25: { label: "Cherukumapalem", lat: 16.73, lng: 80.295 },
  26: { label: "Thulluru Route", lat: 16.5016, lng: 80.3929 },
  27: { label: "Jayanthi", lat: 16.8188, lng: 80.4395 },
  28: { label: "PEDDAPURAM", lat: 16.725, lng: 80.34 },
  29: { label: "ROUTE: THAKKELAPADU", lat: 16.885, lng: 80.115 },
  30: { label: "MANGALAGIRI", lat: 16.4308, lng: 80.5682 },
  31: { label: "TENALI", lat: 16.2367, lng: 80.6475 },
  32: { label: "KONDAPETA", lat: 16.705, lng: 80.235 },
  33: { label: "PANJACENTER", lat: 16.515, lng: 80.625 },
} as const;

export function getBusOriginForCode(
  busCode: number | null | undefined
): { label: string; lat: number; lng: number; busNumber: string } | null {
  if (!busCode || !ROSTER_BUS_ORIGIN_COORDS[busCode]) return null;
  const origin = ROSTER_BUS_ORIGIN_COORDS[busCode];
  return {
    ...origin,
    busNumber: `BUS-${String(busCode).padStart(2, "0")}`,
  };
}

export function buildCollegeDirectionsUrl(
  originLat?: number | null,
  originLng?: number | null
): string {
  const destination = encodeURIComponent(
    "Amrita Sai Institute of Science and Technology, Bathinapadu, Paritala, Vijayawada, Andhra Pradesh 521180"
  );
  if (
    typeof originLat === "number" &&
    typeof originLng === "number" &&
    Number.isFinite(originLat) &&
    Number.isFinite(originLng)
  ) {
    return `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${destination}&travelmode=driving`;
  }
  return COLLEGE_CAMPUS.googleMapsUrl;
}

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

export function getSignalAgeSeconds(
  updatedAt: string | null | undefined,
  nowMs = Date.now()
): number | null {
  if (!updatedAt) return null;
  const ms = nowMs - new Date(updatedAt).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor(ms / 1000));
}

export interface BusSignalHealth {
  tier: "LIVE" | "DEAD_ZONE" | "STALE" | "OFFLINE";
  ageSeconds: number | null;
  badgeText: string;
  detailMessage: string;
  checkpointName: string;
  lastSeenTime: string | null;
  expectedEtaMin: number | null;
}

export function findNearestCheckpointName(params: {
  lat: number;
  lng: number;
  busNumber?: string | null;
  busCode?: number | null;
  routeName?: string | null;
  stops?: { stop_name: string; stop_order: number; lat: number; lng: number }[];
}): { checkpointName: string; nextStopName: string; nextStopEtaMin: number } {
  const { lat, lng, busNumber, busCode, routeName, stops = [] } = params;
  const sortedStops = [...stops].sort((a, b) => a.stop_order - b.stop_order);

  // Check distance to Campus first
  const campusKm = calculateDistanceKm(lat, lng, COLLEGE_CAMPUS.lat, COLLEGE_CAMPUS.lng);
  let nearestName =
    campusKm <= 1.2
      ? "Amrita Sai College (Paritala)"
      : getBusOriginForCode(parseBusCodeFromLabel(busNumber, busCode))?.label ||
        (routeName ? routeName.replace(/^Bus\s+\d+\s*[—-]\s*/i, "") : "Route Corridor");
  let nearestKm = campusKm <= 1.2 ? campusKm : Infinity;
  let nearestStopIdx = -1;

  sortedStops.forEach((s, i) => {
    const d = calculateDistanceKm(lat, lng, s.lat, s.lng);
    if (d < nearestKm) {
      nearestKm = d;
      nearestName = s.stop_name;
      nearestStopIdx = i;
    }
  });

  // Determine next checkpoint ahead toward campus
  let nextStopName = "Amrita Sai College";
  let nextStopKm = campusKm;
  if (nearestStopIdx >= 0 && nearestStopIdx + 1 < sortedStops.length) {
    const nextStop = sortedStops[nearestStopIdx + 1];
    nextStopName = nextStop.stop_name;
    nextStopKm = calculateDistanceKm(lat, lng, nextStop.lat, nextStop.lng);
  }

  return {
    checkpointName: nearestName,
    nextStopName,
    nextStopEtaMin: estimateEtaMinutes(nextStopKm, null),
  };
}

export function getBusSignalHealth(params: {
  updatedAt?: string | null;
  lat?: number | null;
  lng?: number | null;
  speedKmh?: number | null;
  busNumber?: string | null;
  busCode?: number | null;
  routeName?: string | null;
  stops?: { stop_name: string; stop_order: number; lat: number; lng: number }[];
  nowMs?: number;
}): BusSignalHealth {
  const {
    updatedAt,
    lat,
    lng,
    speedKmh,
    busNumber,
    busCode,
    routeName,
    stops,
    nowMs = Date.now(),
  } = params;

  const ageSeconds = getSignalAgeSeconds(updatedAt, nowMs);
  if (ageSeconds === null || typeof lat !== "number" || typeof lng !== "number") {
    return {
      tier: "OFFLINE",
      ageSeconds: null,
      badgeText: "Waiting to Start",
      detailMessage: "Driver has not started live GPS broadcast yet.",
      checkpointName: "Route Origin",
      lastSeenTime: null,
      expectedEtaMin: null,
    };
  }

  const lastSeenTime = new Date(updatedAt!).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const { checkpointName, nextStopName, nextStopEtaMin } = findNearestCheckpointName({
    lat,
    lng,
    busNumber,
    busCode,
    routeName,
    stops,
  });

  const etaMin =
    speedKmh && speedKmh >= 8
      ? Math.max(
          1,
          Math.round(
            (calculateDistanceKm(lat, lng, COLLEGE_CAMPUS.lat, COLLEGE_CAMPUS.lng) /
              Math.min(speedKmh, 70)) *
              60
          )
        )
      : nextStopEtaMin;

  if (ageSeconds < 30) {
    return {
      tier: "LIVE",
      ageSeconds,
      badgeText: `Live (${ageSeconds}s ago)`,
      detailMessage: `Live GPS streaming near ${checkpointName} • Updated ${lastSeenTime}`,
      checkpointName,
      lastSeenTime,
      expectedEtaMin: etaMin,
    };
  }

  if (ageSeconds <= 600) {
    const mins = Math.max(1, Math.round(ageSeconds / 60));
    return {
      tier: "DEAD_ZONE",
      ageSeconds,
      badgeText: `Passing Dead Zone (${mins}m)`,
      detailMessage: `Last seen near ${checkpointName} at ${lastSeenTime}. Expected ETA at ${nextStopName}: ${nextStopEtaMin} min.`,
      checkpointName,
      lastSeenTime,
      expectedEtaMin: nextStopEtaMin,
    };
  }

  const mins = Math.round(ageSeconds / 60);
  return {
    tier: "STALE",
    ageSeconds,
    badgeText: `Weak Signal (${mins}m ago)`,
    detailMessage: `Last seen near ${checkpointName} at ${lastSeenTime}. Expected ETA at ${nextStopName}: ${nextStopEtaMin} min.`,
    checkpointName,
    lastSeenTime,
    expectedEtaMin: nextStopEtaMin,
  };
}
