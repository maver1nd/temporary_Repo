import { InMemoryCacheAdapter } from './memory';
import { RedisCacheAdapter } from './redis';
import type { CacheAdapter } from './types';

export type { CacheAdapter } from './types';
export { InMemoryCacheAdapter } from './memory';
export { RedisCacheAdapter } from './redis';

const globalForCache = globalThis as unknown as {
  cacheAdapter: CacheAdapter | undefined;
};

export function createCacheAdapter(): CacheAdapter {
  const isProd = process.env.NODE_ENV === 'production';
  const driver = process.env.CACHE_DRIVER ?? (isProd ? 'redis' : 'memory');

  if (isProd && driver !== 'redis') {
    throw new Error(
      'In-memory cache is only allowed in local development. Set CACHE_DRIVER=redis and REDIS_URL in production.',
    );
  }

  if (driver === 'redis') {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      throw new Error('REDIS_URL must be set when CACHE_DRIVER=redis.');
    }
    return new RedisCacheAdapter(redisUrl);
  }

  return new InMemoryCacheAdapter();
}

export const cache: CacheAdapter = globalForCache.cacheAdapter ?? createCacheAdapter();

if (process.env.NODE_ENV !== 'production') {
  globalForCache.cacheAdapter = cache;
}
