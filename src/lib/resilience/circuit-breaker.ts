export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export class TimeoutError extends Error {
  constructor(label: string, timeoutMs: number) {
    super(`Operation "${label}" timed out after ${timeoutMs}ms`);
    this.name = "TimeoutError";
  }
}

export class CircuitOpenError extends Error {
  constructor(name: string) {
    super(`Circuit breaker "${name}" is OPEN; failing fast to protect upstream`);
    this.name = "CircuitOpenError";
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 8000,
  label = "request"
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(label, timeoutMs)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failureCount = 0;
  private openedAt = 0;

  constructor(
    public readonly name: string,
    private readonly failureThreshold = 5,
    private readonly resetTimeoutMs = 15_000
  ) {}

  getStatus() {
    if (
      this.state === "OPEN" &&
      Date.now() - this.openedAt >= this.resetTimeoutMs
    ) {
      this.state = "HALF_OPEN";
    }
    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
    };
  }

  async execute<T>(fn: () => Promise<T>, timeoutMs = 8000): Promise<T> {
    const status = this.getStatus();
    if (status.state === "OPEN") {
      throw new CircuitOpenError(this.name);
    }

    try {
      const result = await withTimeout(fn(), timeoutMs, this.name);
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess() {
    this.failureCount = 0;
    this.state = "CLOSED";
  }

  private onFailure() {
    this.failureCount += 1;
    if (this.failureCount >= this.failureThreshold || this.state === "HALF_OPEN") {
      this.state = "OPEN";
      this.openedAt = Date.now();
    }
  }
}

export const supabaseBreaker = new CircuitBreaker("supabase-upstream", 6, 15_000);
