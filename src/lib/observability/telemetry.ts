import "server-only";
import crypto from "node:crypto";
import { logStructured } from "./logger";

interface RouteMetricsBucket {
  samplesMs: number[];
  totalRequests: number;
  errorCount: number;
  lastUpdatedAt: string;
}

const MAX_SAMPLES = 250;
const routeMetrics = new Map<string, RouteMetricsBucket>();

export function extractTraceId(request?: Request): string {
  if (!request) return crypto.randomUUID();
  const reqId = request.headers.get("x-request-id");
  if (reqId) return reqId;
  const traceparent = request.headers.get("traceparent");
  if (traceparent) {
    const parts = traceparent.split("-");
    if (parts[1]) return parts[1];
  }
  return crypto.randomUUID();
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return Math.round(sorted[idx]);
}

export function recordRouteLatency(
  route: string,
  durationMs: number,
  statusCode: number,
  traceId: string
) {
  const bucket = routeMetrics.get(route) ?? {
    samplesMs: [],
    totalRequests: 0,
    errorCount: 0,
    lastUpdatedAt: new Date().toISOString(),
  };

  bucket.totalRequests += 1;
  if (statusCode >= 500) bucket.errorCount += 1;
  bucket.lastUpdatedAt = new Date().toISOString();
  bucket.samplesMs.push(durationMs);
  if (bucket.samplesMs.length > MAX_SAMPLES) {
    bucket.samplesMs.shift();
  }
  routeMetrics.set(route, bucket);

  if (durationMs > 1500 || statusCode >= 500) {
    logStructured(statusCode >= 500 ? "error" : "warn", "API route telemetry", {
      traceId,
      route,
      statusCode,
      durationMs: Math.round(durationMs),
    });
  }
}

export function getLatencyMetricsSummary() {
  const summary: Record<
    string,
    {
      totalRequests: number;
      errorCount: number;
      avgMs: number;
      p50Ms: number;
      p95Ms: number;
      p99Ms: number;
      lastUpdatedAt: string;
    }
  > = {};

  for (const [route, bucket] of routeMetrics.entries()) {
    const sorted = [...bucket.samplesMs].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    summary[route] = {
      totalRequests: bucket.totalRequests,
      errorCount: bucket.errorCount,
      avgMs: sorted.length ? Math.round(sum / sorted.length) : 0,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      p99Ms: percentile(sorted, 99),
      lastUpdatedAt: bucket.lastUpdatedAt,
    };
  }

  return summary;
}

export async function tracedApiHandler(
  routeName: string,
  request: Request,
  fn: (traceId: string) => Promise<Response>
): Promise<Response> {
  const traceId = extractTraceId(request);
  const start = performance.now();
  try {
    const response = await fn(traceId);
    const elapsed = performance.now() - start;
    recordRouteLatency(routeName, elapsed, response.status, traceId);
    response.headers.set("X-Trace-Id", traceId);
    response.headers.set("X-Response-Time", `${Math.round(elapsed)}ms`);
    return response;
  } catch (err) {
    const elapsed = performance.now() - start;
    recordRouteLatency(routeName, elapsed, 500, traceId);
    logStructured("error", `Unhandled exception in ${routeName}`, {
      traceId,
      route: routeName,
      durationMs: Math.round(elapsed),
      error: err instanceof Error ? err.message : String(err),
    });
    return Response.json(
      { error: "Internal server error", traceId },
      { status: 500, headers: { "X-Trace-Id": traceId } }
    );
  }
}
