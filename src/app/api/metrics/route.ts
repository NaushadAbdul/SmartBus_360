import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { getLatencyMetricsSummary } from "@/lib/observability/telemetry";
import { getCacheBackendName } from "@/lib/cache/redis";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    cacheBackend: getCacheBackendName(),
    circuitBreaker: supabaseBreaker.getStatus(),
    routes: getLatencyMetricsSummary(),
  });
}
