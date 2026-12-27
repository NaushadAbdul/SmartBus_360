import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isInstitutionalStudentEmail } from "@/lib/validators/schemas";
import { findEnrolledTransportStudent } from "@/lib/auth/transport-roster";
import { DEVICE_COOKIE_NAME } from "@/lib/auth/device-session";
import type { Profile, StaffPermissions, UserRole } from "@/types/database";

/**
 * Memoized per-request and uses fast JWKS claim verification (~2ms) + single DB profile check.
 */
export const getAuthenticatedProfile = cache(async (): Promise<Profile | null> => {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;

  if (claimsError || !claims?.sub) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", claims.sub)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) {
    return null;
  }

  if (profile.role === "STUDENT") {
    const claimEmail = typeof claims.email === "string" ? claims.email : "";
    const metaVerified = (claims.user_metadata as { email_verified?: boolean } | undefined)
      ?.email_verified;

    if (
      !isInstitutionalStudentEmail(profile.email) ||
      !isInstitutionalStudentEmail(claimEmail)
    ) {
      return null;
    }

    if (metaVerified === false) {
      return null;
    }

    if (metaVerified === undefined) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email_confirmed_at) {
        return null;
      }
    }

    // Strictly restrict active student portal sessions to enrolled college transport students
    const transportCheck = await findEnrolledTransportStudent(supabase, profile.email);
    if (!transportCheck.enrolled) {
      return null;
    }

    // Strict Single-Device Lock: if active_device_token is bound on profile, require matching cookie
    const activeToken = (profile as { active_device_token?: string | null })
      .active_device_token;
    if (activeToken) {
      const cookieStore = await cookies();
      const deviceCookie = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
      if (!deviceCookie || deviceCookie !== activeToken) {
        return null;
      }
    }
  }

  return profile as Profile;
});

export async function requireRole(allowedRoles: UserRole[]): Promise<Profile> {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    redirect("/login");
  }
  if (!allowedRoles.includes(profile.role)) {
    redirect("/unauthorized");
  }
  return profile;
}

export async function requireApiRole(
  allowedRoles: UserRole[],
  requiredStaffPerm?: keyof StaffPermissions
): Promise<{ profile: Profile } | { errorResponse: Response }> {
  if (!isSupabaseConfigured()) {
    return {
      errorResponse: Response.json(
        { error: "Supabase environment is not configured." },
        { status: 503 }
      ),
    };
  }

  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return {
      errorResponse: Response.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (!allowedRoles.includes(profile.role)) {
    return {
      errorResponse: Response.json(
        {
          error: `Access denied: your current browser session is signed in as ${profile.role} (${profile.email}), which cannot access this ${allowedRoles.join("/")} action. Please sign in with an authorized account.`,
        },
        { status: 403 }
      ),
    };
  }

  if (
    profile.role === "STAFF" &&
    requiredStaffPerm &&
    !profile.staff_permissions?.[requiredStaffPerm]
  ) {
    return {
      errorResponse: Response.json(
        { error: `Missing required permission: ${requiredStaffPerm}` },
        { status: 403 }
      ),
    };
  }

  return { profile };
}

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "/admin/dashboard";
    case "STAFF":
      return "/staff/dashboard";
    case "DRIVER":
      return "/driver/bus-tracker";
    case "STUDENT":
      return "/student/dashboard";
  }
}
