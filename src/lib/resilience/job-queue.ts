import "server-only";
import { logStructured } from "@/lib/observability/logger";

/**
 * Dispatches non-blocking background work (cache invalidation, secondary telemetry)
 * without delaying the HTTP response to the user.
 */
export function enqueueBackgroundJob(
  jobName: string,
  fn: () => Promise<void>
): void {
  queueMicrotask(() => {
    void fn().catch((err) => {
      logStructured("error", `Background job failed: ${jobName}`, {
        jobName,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  });
}
