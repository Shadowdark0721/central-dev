export type MemoryEntry = { author: string; text: string; at: number };

export class ConversationMemory {
  private readonly channels = new Map<string, MemoryEntry[]>();

  constructor(
    private readonly maxPerChannel = 12,
    private readonly maxChannels = 300,
    private readonly ttlMs = 45 * 60_000,
  ) {}

  record(channelId: string, author: string, text: string): void {
    const clean = text.trim();
    if (!clean) return;
    const entries = this.channels.get(channelId) ?? [];
    entries.push({ author, text: clean.slice(0, 400), at: Date.now() });
    while (entries.length > this.maxPerChannel) entries.shift();
    this.channels.delete(channelId);
    this.channels.set(channelId, entries);
    while (this.channels.size > this.maxChannels) {
      const oldest = this.channels.keys().next().value;
      if (oldest === undefined) break;
      this.channels.delete(oldest);
    }
  }

  read(channelId: string, limit = 10): MemoryEntry[] {
    const entries = this.channels.get(channelId) ?? [];
    const cutoff = Date.now() - this.ttlMs;
    return entries.filter((entry) => entry.at >= cutoff).slice(-limit);
  }

  forget(channelId: string): void {
    this.channels.delete(channelId);
  }

  prune(): void {
    const cutoff = Date.now() - this.ttlMs;
    for (const [channelId, entries] of this.channels) {
      const alive = entries.filter((entry) => entry.at >= cutoff);
      if (alive.length === 0) this.channels.delete(channelId);
      else this.channels.set(channelId, alive);
    }
  }

  stats(): { channels: number; entries: number } {
    let entries = 0;
    for (const list of this.channels.values()) entries += list.length;
    return { channels: this.channels.size, entries };
  }
}

export const conversationMemory = new ConversationMemory();
