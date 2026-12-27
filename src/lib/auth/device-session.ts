import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const DEVICE_COOKIE_NAME = "asist_device_token";

export function isProdHttpsCookie(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    (Boolean(process.env.VERCEL) ||
      (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false))
  );
}

export function getDeviceCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 365) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProdHttpsCookie(),
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function generateDeviceSessionToken(): string {
  return `DEV-${crypto.randomBytes(16).toString("hex")}`;
}

export type DeviceLockOutcome =
  | { allowed: true; deviceToken: string; schemaReady: boolean }
  | { allowed: false; reason: "multi-device-restricted" };

/**
 * Binds or verifies the active device token for a student profile.
 * - If active_device_token is null -> claims this device cleanly.
 * - If incomingDeviceToken matches active_device_token -> refreshes heartbeat.
 * - If active_device_token is non-null and incomingDeviceToken differs/missing -> RESTRICT!
 */
export async function claimOrValidateStudentDeviceSession(
  admin: SupabaseClient,
  userId: string,
  incomingDeviceToken?: string | null,
  options?: { allowClaimIfNull?: boolean }
): Promise<DeviceLockOutcome> {
  const allowClaimIfNull = options?.allowClaimIfNull ?? true;
  const { data: row, error } = await admin
    .from("profiles")
    .select("id, active_device_token")
    .eq("id", userId)
    .maybeSingle();

  // Gracefully allow until migration 009 is executed
  if (error && /column .* does not exist/i.test(error.message || "")) {
    return {
      allowed: true,
      deviceToken: incomingDeviceToken || generateDeviceSessionToken(),
      schemaReady: false,
    };
  }

  if (error || !row) {
    return {
      allowed: true,
      deviceToken: incomingDeviceToken || generateDeviceSessionToken(),
      schemaReady: false,
    };
  }

  const currentToken = (row as { active_device_token?: string | null }).active_device_token;

  if (currentToken && currentToken !== incomingDeviceToken) {
    return { allowed: false, reason: "multi-device-restricted" };
  }

  if (!currentToken && !allowClaimIfNull) {
    return { allowed: false, reason: "multi-device-restricted" };
  }

  const tokenToPersist = currentToken || incomingDeviceToken || generateDeviceSessionToken();
  await admin
    .from("profiles")
    .update({
      active_device_token: tokenToPersist,
      active_device_updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  return { allowed: true, deviceToken: tokenToPersist, schemaReady: true };
}

/**
 * Clears active_device_token when the genuine logged-in device logs out cleanly.
 * Never clears if the caller's cookie does not match active_device_token.
 */
export async function releaseStudentDeviceSession(
  admin: SupabaseClient,
  userId: string,
  incomingDeviceToken?: string | null
): Promise<void> {
  const { data: row, error } = await admin
    .from("profiles")
    .select("id, role, active_device_token")
    .eq("id", userId)
    .maybeSingle();

  if (error || !row) return;
  if (row.role !== "STUDENT") return;

  const currentToken = (row as { active_device_token?: string | null }).active_device_token;
  if (currentToken && currentToken !== incomingDeviceToken) {
    return;
  }

  await admin
    .from("profiles")
    .update({
      active_device_token: null,
      active_device_updated_at: new Date().toISOString(),
    })
    .eq("id", userId);
}
