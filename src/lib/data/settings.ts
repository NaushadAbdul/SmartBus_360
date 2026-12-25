import "server-only";
import { unstable_cache } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CollegeSettings } from "@/types/database";

export const getCollegeSettings = unstable_cache(
  async (): Promise<CollegeSettings | null> => {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.from("college_settings").select("*").limit(1).maybeSingle();
    return (data ?? null) as CollegeSettings | null;
  },
  ["college-settings"],
  { revalidate: 300, tags: ["college-settings"] }
);
