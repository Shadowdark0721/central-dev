import { Writable } from "node:stream";

export type DevLogLevel = 10 | 20 | 30 | 40 | 50 | 60;

export interface DevLogEntry {
  level: DevLogLevel;
  time: number;
  msg: string;
  pkg: string;
  event?: boolean;
}

const MAX_ENTRIES = 500;

function isEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.DEV_COMMAND_CENTER === "true"
  );
}

export class DevLogBuffer {
  private entries: DevLogEntry[] = [];
  private listeners = new Set<(entry: DevLogEntry) => void>();

  get enabled(): boolean {
    return isEnabled();
  }

  push(entry: DevLogEntry): void {
    if (!this.enabled) {
      return;
    }
    this.entries.push(entry);
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.splice(0, this.entries.length - MAX_ENTRIES);
    }
    for (const listener of [...this.listeners]) {
      listener(entry);
    }
  }

  history(limit = 100): DevLogEntry[] {
    return this.entries.slice(-limit);
  }

  subscribe(listener: (entry: DevLogEntry) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const devLog = new DevLogBuffer();

export function devDestination(): Writable {
  return new Writable({
    write(chunk, _encoding, callback) {
      try {
        const line = JSON.parse(String(chunk));
        devLog.push({
          level: line.level as DevLogLevel,
          time: line.time as number,
          msg: String(line.msg ?? ""),
          pkg: String(line.name ?? "app"),
          event: line.event === true,
        });
      } catch {
        void 0;
      }
      process.stdout.write(chunk);
      callback();
    },
  });
}
