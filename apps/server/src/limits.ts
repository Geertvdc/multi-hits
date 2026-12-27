/** Allows bursts, then a steady number per second. */
export class RateLimit {
  private tokens: number;
  private updatedAt: number;

  constructor(
    private readonly burst: number,
    private readonly perSecond: number,
    now: number,
  ) {
    this.tokens = burst;
    this.updatedAt = now;
  }

  allow(now: number): boolean {
    const earned = ((now - this.updatedAt) / 1000) * this.perSecond;
    this.tokens = Math.min(this.burst, this.tokens + Math.max(0, earned));
    this.updatedAt = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** Counts attempts per address in fixed windows. */
export class AttemptLimit {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  isBlocked(address: string, now: number): boolean {
    const entry = this.attempts.get(address);
    return entry !== undefined && entry.resetAt > now && entry.count >= this.max;
  }

  add(address: string, now: number): void {
    const entry = this.attempts.get(address);
    if (entry && entry.resetAt > now) entry.count += 1;
    else this.attempts.set(address, { count: 1, resetAt: now + this.windowMs });
  }

  /** Forgets old entries, so the list cannot grow forever. */
  clean(now: number): void {
    for (const [address, { resetAt }] of this.attempts) {
      if (resetAt <= now) this.attempts.delete(address);
    }
  }
}
