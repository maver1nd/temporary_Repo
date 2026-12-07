import type { CacheAdapter } from './types';

interface CacheEntry {
  value: unknown;
  expiresAtMs: number;
}

interface RateCounter {
  count: number;
  resetAtMs: number;
}

const LAST_PURGE_KEY = '__meta:last_purge_ms';

export class InMemoryCacheAdapter implements CacheAdapter {
  private readonly store = new Map<string, CacheEntry>();
  private readonly counters = new Map<string, RateCounter>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private lastPurgeMs: number | null = null;

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) {
      this.store.delete(key);
      return;
    }
    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  async incrWithWindow(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; resetAtMs: number }> {
    const now = Date.now();
    const existing = this.counters.get(key);
    if (!existing || now >= existing.resetAtMs) {
      const fresh = { count: 1, resetAtMs: now + windowSeconds * 1000 };
      this.counters.set(key, fresh);
      return { ...fresh };
    }
    existing.count += 1;
    return { ...existing };
  }

  async getOrSet<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }
    const existingFlight = this.inflight.get(key);
    if (existingFlight) {
      return (await existingFlight) as T;
    }
    const flight = loader()
      .then(async (result) => {
        await this.set(key, result, ttlSeconds);
        return result;
      })
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, flight);
    return flight;
  }

  async getLastPurgeTimestamp(): Promise<number | null> {
    const fromStore = await this.get<number>(LAST_PURGE_KEY);
    return fromStore ?? this.lastPurgeMs;
  }

  async markPurged(nowMs = Date.now()): Promise<void> {
    this.lastPurgeMs = nowMs;
    this.store.set(LAST_PURGE_KEY, {
      value: nowMs,
      expiresAtMs: nowMs + 86_400_000,
    });
  }

  clearAllForTesting(): void {
    this.store.clear();
    this.counters.clear();
    this.inflight.clear();
    this.lastPurgeMs = null;
  }
}
