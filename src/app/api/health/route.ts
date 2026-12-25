import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { getCacheBackendName } from "@/lib/cache/redis";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

export const dynamic = "force-dynamic";

export async function GET() {
  const start = performance.now();
  let dbHealthy = false;
  let dbError: string | null = null;

  if (isSupabaseAdminConfigured()) {
    try {
      const admin = createSupabaseAdminClient();
      const { error } = await supabaseBreaker.execute(async () => {
        return await admin.from("college_settings").select("id").limit(1);
      }, 4000);
      dbHealthy = !error;
      if (error) dbError = error.message;
    } catch (err) {
      dbError = err instanceof Error ? err.message : "Database check failed";
    }
  } else {
    dbError = "Supabase credentials not configured";
  }

  const latencyMs = Math.round(performance.now() - start);
  const status = dbHealthy ? 200 : 503;

  return NextResponse.json(
    {
      status: dbHealthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      latencyMs,
      database: { connected: dbHealthy, error: dbError },
      cache: { backend: getCacheBackendName() },
      circuitBreaker: supabaseBreaker.getStatus(),
    },
    { status }
  );
}
