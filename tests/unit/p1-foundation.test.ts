import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCacheAdapter, InMemoryCacheAdapter, RedisCacheAdapter } from '@/lib/cache';
import { createStorageAdapter, LocalDiskStorageAdapter, S3StorageAdapter, verifyMediaToken } from '@/lib/storage';
import { getReleaseStatusTransport } from '@/lib/config/release-transport';
import { formatInr } from '@/lib/format/inr';
import { formatIstDate } from '@/lib/format/time';
import { decryptSecret, encryptSecret, hashPassword, verifyPassword } from '@/lib/auth/crypto';

describe('Phase 1 foundation utilities & adapters', () => {
  it('formats INR with Indian grouping and omits whole-rupee decimals (BR-11, FR-PRZ-01)', () => {
    expect(formatInr(15000)).toBe('₹15,000');
    expect(formatInr('124000.00')).toBe('₹1,24,000');
    expect(formatInr(124000.5)).toBe('₹1,24,000.50');
    expect(formatInr(0)).toBe('₹0');
  });

  it('formats dates in IST (Asia/Kolkata)', () => {
    const formatted = formatIstDate('2026-12-06T19:00:00.000Z'); // 07 Dec 2026 00:30 IST
    expect(formatted).toContain('07');
    expect(formatted).toContain('2026');
  });

  it('in-memory cache handles TTL expiry, prefix purge, rate counters, and single-flight coalescing', async () => {
    const cache = new InMemoryCacheAdapter();
    await cache.set('gate:tech-talk', { open: false }, 60);
    await cache.set('gate:tech-debate', { open: true }, 60);
    expect(await cache.get<{ open: boolean }>('gate:tech-talk')).toEqual({ open: false });

    await cache.delByPrefix('gate:');
    expect(await cache.get('gate:tech-talk')).toBeNull();
    expect(await cache.get('gate:tech-debate')).toBeNull();

    let calls = 0;
    const [a, b] = await Promise.all([
      cache.getOrSet('coalesce', 10, async () => {
        calls += 1;
        return 42;
      }),
      cache.getOrSet('coalesce', 10, async () => {
        calls += 1;
        return 42;
      }),
    ]);
    expect(a).toBe(42);
    expect(b).toBe(42);
    expect(calls).toBe(1);

    const c1 = await cache.incrWithWindow('rl:ip1', 60);
    const c2 = await cache.incrWithWindow('rl:ip1', 60);
    expect(c1.count).toBe(1);
    expect(c2.count).toBe(2);
  });

  it('local storage adapter stores, retrieves, copies, and signs media URLs safely', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tecktrek-store-'));
    try {
      const adapter = new LocalDiskStorageAdapter(tmpDir);
      const payload = Buffer.from('hello-webp');
      await adapter.putObject({
        key: 'winners/test-1.webp',
        visibility: 'PRIVATE',
        body: payload,
        contentType: 'image/webp',
      });

      const loaded = await adapter.getObject('winners/test-1.webp', 'PRIVATE');
      expect(loaded?.body.toString()).toBe('hello-webp');
      expect(loaded?.contentType).toBe('image/webp');

      const signed = await adapter.getSignedUrl({
        key: 'winners/test-1.webp',
        visibility: 'PRIVATE',
        expiresInSeconds: 300,
      });
      const token = new URL(signed, 'http://localhost').searchParams.get('token') ?? '';
      expect(
        verifyMediaToken({
          key: 'winners/test-1.webp',
          visibility: 'PRIVATE',
          token,
        }),
      ).toBe(true);
      expect(
        verifyMediaToken({
          key: 'winners/other.webp',
          visibility: 'PRIVATE',
          token,
        }),
      ).toBe(false);

      await adapter.copyObject({
        sourceKey: 'winners/test-1.webp',
        sourceVisibility: 'PRIVATE',
        destKey: 'pub/abc.webp',
        destVisibility: 'PUBLIC',
      });
      const pubLoaded = await adapter.getObject('pub/abc.webp', 'PUBLIC');
      expect(pubLoaded?.body.toString()).toBe('hello-webp');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('hashes and verifies passwords with Argon2id and encrypts TOTP secrets', async () => {
    const hash = await hashPassword('TeckTrek!2026SuperAdmin');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'TeckTrek!2026SuperAdmin')).toBe(true);
    expect(await verifyPassword(hash, 'wrong-password')).toBe(false);

    const enc = encryptSecret('JBSWY3DPEHPK3PXP');
    expect(decryptSecret(enc)).toBe('JBSWY3DPEHPK3PXP');
  });

  describe('Netlify / production adapter & transport selection', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('uses in-memory cache and local storage only in non-production dev/test', () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('CACHE_DRIVER', 'memory');
      vi.stubEnv('STORAGE_DRIVER', 'local');
      expect(createCacheAdapter()).toBeInstanceOf(InMemoryCacheAdapter);
      expect(createStorageAdapter()).toBeInstanceOf(LocalDiskStorageAdapter);
      expect(getReleaseStatusTransport()).toBe('sse');
    });

    it('enforces Redis cache, S3 storage, and polling transport in production', () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('CACHE_DRIVER', 'memory');
      expect(() => createCacheAdapter()).toThrow(/In-memory cache is only allowed in local development/);

      vi.stubEnv('CACHE_DRIVER', 'redis');
      vi.stubEnv('REDIS_URL', 'redis://localhost:6379');
      expect(createCacheAdapter()).toBeInstanceOf(RedisCacheAdapter);

      vi.stubEnv('STORAGE_DRIVER', 'local');
      expect(() => createStorageAdapter()).toThrow(/Local disk storage is only allowed in local development/);

      vi.stubEnv('STORAGE_DRIVER', 's3');
      vi.stubEnv('S3_PRIVATE_BUCKET', 'priv-bucket');
      vi.stubEnv('S3_PUBLIC_BUCKET', 'pub-bucket');
      expect(createStorageAdapter()).toBeInstanceOf(S3StorageAdapter);

      vi.stubEnv('NEXT_PUBLIC_RELEASE_STATUS_TRANSPORT', 'sse');
      expect(getReleaseStatusTransport()).toBe('polling');
    });
  });
});
