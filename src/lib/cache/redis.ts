import Redis from 'ioredis';
import type { CacheAdapter } from './types';

const LAST_PURGE_KEY = 'tecktrek:meta:last_purge_ms';

export class RedisCacheAdapter implements CacheAdapter {
  private readonly client: Redis;
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) {
      await this.client.del(key);
      return;
    }
    const ttlMs = Math.max(1, Math.round(ttlSeconds * 1000));
    await this.client.set(key, JSON.stringify(value), 'PX', ttlMs);
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } while (cursor !== '0');
  }

  async incrWithWindow(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; resetAtMs: number }> {
    const count = await this.client.incr(key);
    if (count === 1) {
      await this.client.expire(key, windowSeconds);
    }
    const ttl = await this.client.pttl(key);
    const resetAtMs = Date.now() + (ttl > 0 ? ttl : windowSeconds * 1000);
    return { count, resetAtMs };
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
    const raw = await this.client.get(LAST_PURGE_KEY);
    return raw ? Number(raw) : null;
  }

  async markPurged(nowMs = Date.now()): Promise<void> {
    await this.client.set(LAST_PURGE_KEY, String(nowMs), 'EX', 86_400);
  }
}
