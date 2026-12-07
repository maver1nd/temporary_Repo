export interface CacheAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
  incrWithWindow(key: string, windowSeconds: number): Promise<{ count: number; resetAtMs: number }>;
  getOrSet<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T>;
  getLastPurgeTimestamp(): Promise<number | null>;
  markPurged(nowMs?: number): Promise<void>;
}
