export const COLLEGE_CAMPUS = {
  name: "Amrita Sai Institute of Science & Technology",
  place: "Paritala, Vijayawada",
  lat: 16.6135,
  lng: 80.4255,
} as const;

export const CAMPUS_BUS_CORRIDORS = [
  "Nandigama → Paritala College",
  "Jaggayyapeta → Paritala College",
  "Chilakallu → Paritala College",
  "Gollapudi → Paritala College",
  "Ibrahimpatnam → Gollapudi → College",
  "Bhavanipuram → Paritala College",
  "Singh Nagar → Paritala College",
  "Chittinagar → Paritala College",
  "Mangalagiri → Paritala College",
] as const;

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
