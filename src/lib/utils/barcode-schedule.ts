import type { CollegeSettings } from "@/types/database";
import { getISTDateString } from "@/lib/utils/ist-date";

export interface BarcodeWindowStatus {
  isActive: boolean;
  mode: "AUTO" | "MANUAL_ACTIVE" | "MANUAL_PAUSED";
  activePeriod: "MORNING" | "EVENING" | "MANUAL" | "PAUSED" | "OFFLINE";
  matchedSessionCode: "MORNING" | "EVENING" | null;
  currentTimeIST: string; // HH:mm
  statusLabel: string;
  detailMessage: string;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
}

const DEFAULT_MORNING_START = "07:30";
const DEFAULT_MORNING_END = "10:30";
const DEFAULT_EVENING_START = "16:00";
const DEFAULT_EVENING_END = "19:00";

function normalizeHm(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function toMinutes(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatHm12h(hm: string): string {
  const [hRaw, mRaw] = hm.split(":").map(Number);
  const h = hRaw || 0;
  const m = mRaw || 0;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function getISTHm(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour === "24" ? "00" : hour}:${minute}`;
}

function isWithinRange(nowMins: number, startHm: string, endHm: string): boolean {
  const start = toMinutes(startHm);
  const end = toMinutes(endHm);
  if (start === end) return false;
  if (start < end) {
    return nowMins >= start && nowMins <= end;
  }
  // Overnight wrap guard
  return nowMins >= start || nowMins <= end;
}

export function evaluateBarcodeWindowStatus(
  settings: Partial<CollegeSettings> | null | undefined,
  now = new Date()
): BarcodeWindowStatus {
  const morningStart = normalizeHm(settings?.morning_start_time, DEFAULT_MORNING_START);
  const morningEnd = normalizeHm(settings?.morning_end_time, DEFAULT_MORNING_END);
  const eveningStart = normalizeHm(settings?.evening_start_time, DEFAULT_EVENING_START);
  const eveningEnd = normalizeHm(settings?.evening_end_time, DEFAULT_EVENING_END);
  const currentTimeIST = getISTHm(now);
  const nowMins = toMinutes(currentTimeIST);

  const inMorning = isWithinRange(nowMins, morningStart, morningEnd);
  const inEvening = isWithinRange(nowMins, eveningStart, eveningEnd);

  // Explicit admin override takes immediate precedence
  if (settings?.barcode_force_active === true) {
    const inferredSession: "MORNING" | "EVENING" =
      nowMins >= toMinutes(eveningStart) || nowMins >= 12 * 60 ? "EVENING" : "MORNING";
    return {
      isActive: true,
      mode: "MANUAL_ACTIVE",
      activePeriod: "MANUAL",
      matchedSessionCode: inMorning ? "MORNING" : inEvening ? "EVENING" : inferredSession,
      currentTimeIST,
      statusLabel: "Barcode Active (Admin Override)",
      detailMessage: `Manually activated by Admin. Scheduled windows: Morning ${formatHm12h(morningStart)}–${formatHm12h(morningEnd)} & Evening ${formatHm12h(eveningStart)}–${formatHm12h(eveningEnd)} IST.`,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
    };
  }

  if (settings?.barcode_force_active === false) {
    return {
      isActive: false,
      mode: "MANUAL_PAUSED",
      activePeriod: "PAUSED",
      matchedSessionCode: null,
      currentTimeIST,
      statusLabel: "Barcode Paused by Admin",
      detailMessage: `Scanning is currently paused by the administrator.Scheduled activation: Morning ${formatHm12h(morningStart)}–${formatHm12h(morningEnd)} & Evening ${formatHm12h(eveningStart)}–${formatHm12h(eveningEnd)} IST.`,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
    };
  }

  // Schedule disabled = always active
  if (settings?.barcode_schedule_enabled === false) {
    const inferredSession: "MORNING" | "EVENING" = nowMins >= 12 * 60 ? "EVENING" : "MORNING";
    return {
      isActive: true,
      mode: "AUTO",
      activePeriod: inferredSession,
      matchedSessionCode: inferredSession,
      currentTimeIST,
      statusLabel: "Barcode Always Active",
      detailMessage: "24/7 barcode scanning is enabled (time-window restriction disabled).",
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
    };
  }

  if (inMorning) {
    return {
      isActive: true,
      mode: "AUTO",
      activePeriod: "MORNING",
      matchedSessionCode: "MORNING",
      currentTimeIST,
      statusLabel: "Morning Barcode Active",
      detailMessage: `Morning session scanning is LIVE until ${formatHm12h(morningEnd)} IST. Evening reactivates at ${formatHm12h(eveningStart)} IST.`,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
    };
  }

  if (inEvening) {
    return {
      isActive: true,
      mode: "AUTO",
      activePeriod: "EVENING",
      matchedSessionCode: "EVENING",
      currentTimeIST,
      statusLabel: "Evening Barcode Active",
      detailMessage: `Evening session scanning is LIVE (${formatHm12h(eveningStart)}–${formatHm12h(eveningEnd)} IST).`,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
    };
  }

  const nextWindowText =
    nowMins < toMinutes(morningStart)
      ? `Morning window opens at ${formatHm12h(morningStart)} IST`
      : nowMins < toMinutes(eveningStart)
        ? `Evening window activates at ${formatHm12h(eveningStart)} IST`
        : `Next Morning window opens at ${formatHm12h(morningStart)} IST`;

  return {
    isActive: false,
    mode: "AUTO",
    activePeriod: "OFFLINE",
    matchedSessionCode: null,
    currentTimeIST,
    statusLabel: "Barcode Inactive (Outside Schedule)",
    detailMessage: `${nextWindowText}. Configured windows: Morning ${formatHm12h(morningStart)}–${formatHm12h(morningEnd)} | Evening ${formatHm12h(eveningStart)}–${formatHm12h(eveningEnd)} IST.`,
    morningStart,
    morningEnd,
    eveningStart,
    eveningEnd,
  };
}

export interface SessionSlotState {
  morningActive: boolean;
  morningEnded: boolean;
  eveningActive: boolean;
  eveningEnded: boolean;
}

/**
 * Evaluates whether Morning and Evening attendance windows are currently active
 * or have already closed for a given IST date so unscanned students become A (Absent).
 */
export function evaluateSessionSlotClosedState(
  settings: Partial<CollegeSettings> | null | undefined,
  dateIST: string,
  options?: {
    hasMorningScans?: boolean;
    hasEveningScans?: boolean;
    now?: Date;
  }
): SessionSlotState {
  const now = options?.now ?? new Date();
  const todayIST = getISTDateString(now);

  if (dateIST > todayIST) {
    return {
      morningActive: false,
      morningEnded: false,
      eveningActive: false,
      eveningEnded: false,
    };
  }

  if (dateIST < todayIST) {
    return {
      morningActive: false,
      morningEnded: Boolean(options?.hasMorningScans),
      eveningActive: false,
      eveningEnded: Boolean(options?.hasEveningScans),
    };
  }

  const windowStatus = evaluateBarcodeWindowStatus(settings, now);
  const nowMins = toMinutes(windowStatus.currentTimeIST);
  const morningEndMins = toMinutes(windowStatus.morningEnd);
  const eveningEndMins = toMinutes(windowStatus.eveningEnd);

  const inMorning = isWithinRange(
    nowMins,
    windowStatus.morningStart,
    windowStatus.morningEnd
  );
  const inEvening = isWithinRange(
    nowMins,
    windowStatus.eveningStart,
    windowStatus.eveningEnd
  );

  const morningOverrideOpen =
    settings?.barcode_force_active === true &&
    windowStatus.matchedSessionCode === "MORNING";
  const eveningOverrideOpen =
    settings?.barcode_force_active === true &&
    windowStatus.matchedSessionCode === "EVENING";

  const morningActive =
    morningOverrideOpen ||
    (settings?.barcode_force_active !== false &&
      (settings?.barcode_schedule_enabled === false
        ? nowMins < 12 * 60
        : inMorning));

  const eveningActive =
    eveningOverrideOpen ||
    (settings?.barcode_force_active !== false &&
      (settings?.barcode_schedule_enabled === false
        ? nowMins >= 12 * 60
        : inEvening));

  const morningPausedWithScans =
    settings?.barcode_force_active === false && Boolean(options?.hasMorningScans);
  const eveningPausedWithScans =
    settings?.barcode_force_active === false && Boolean(options?.hasEveningScans);

  const morningEnded =
    !morningActive &&
    (morningPausedWithScans ||
      (Boolean(options?.hasMorningScans) && nowMins > morningEndMins));

  const eveningEnded =
    !eveningActive &&
    (eveningPausedWithScans ||
      (Boolean(options?.hasEveningScans) && nowMins > eveningEndMins));

  return {
    morningActive,
    morningEnded,
    eveningActive,
    eveningEnded,
  };
}
