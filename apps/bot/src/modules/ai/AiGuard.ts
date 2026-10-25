type Bucket = { count: number; resetAt: number };

export type CallStatus = "ok" | "rate" | "daily";

const OWNER_RATE_PER_MINUTE = 20;

export class AiGuard {
  private readonly users = new Map<string, Bucket>();
  private dayKey = "";
  private callsToday = 0;
  private actionsToday = 0;

  constructor(
    private readonly dailyCallLimit: number,
    private readonly userRatePerMinute: number,
  ) {}

  private rollDay(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.dayKey) {
      this.dayKey = today;
      this.callsToday = 0;
      this.actionsToday = 0;
    }
  }

  tryCall(userId: string, owner = false): CallStatus {
    this.rollDay();
    if (this.callsToday >= this.dailyCallLimit) return "daily";
    const now = Date.now();
    const limit = owner ? Math.max(this.userRatePerMinute, OWNER_RATE_PER_MINUTE) : this.userRatePerMinute;
    const bucket = this.users.get(userId);
    if (!bucket || bucket.resetAt <= now) {
      this.users.set(userId, { count: 1, resetAt: now + 60_000 });
      return "ok";
    }
    if (bucket.count >= limit) return "rate";
    bucket.count += 1;
    return "ok";
  }

  canCall(userId: string): boolean {
    return this.tryCall(userId) === "ok";
  }

  canClassify(): boolean {
    this.rollDay();
    return this.callsToday < this.dailyCallLimit;
  }

  noteCall(): void {
    this.rollDay();
    this.callsToday += 1;
  }

  canAct(): boolean {
    this.rollDay();
    return this.actionsToday < 40;
  }

  noteAction(): void {
    this.rollDay();
    this.actionsToday += 1;
  }

  prune(): void {
    const now = Date.now();
    for (const [key, bucket] of this.users) {
      if (bucket.resetAt <= now) this.users.delete(key);
    }
  }

  stats(): { callsToday: number; actionsToday: number; users: number } {
    this.rollDay();
    return { callsToday: this.callsToday, actionsToday: this.actionsToday, users: this.users.size };
  }
}
