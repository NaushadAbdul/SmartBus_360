import { redirect } from "next/navigation";
import { getAuthenticatedProfile, getHomePathForRole } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LandingShowcase } from "@/components/home/LandingShowcase";

export default async function HomePage() {
  if (isSupabaseConfigured()) {
    const profile = await getAuthenticatedProfile();
    if (profile) {
      redirect(getHomePathForRole(profile.role));
    }
  }

  return <LandingShowcase configured={isSupabaseConfigured()} />;
}
