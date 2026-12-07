import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { StorageAdapter, StorageVisibility, StoredObjectMeta } from './types';

function getSigningSecret(): string {
  return process.env.MEDIA_SIGNING_SECRET ?? 'dev-media-signing-secret-change-me-32-chars';
}

export function sanitizeStorageKey(key: string): string {
  const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || !/^[a-zA-Z0-9/_\-.]+$/.test(normalized)) {
    throw new Error('Invalid storage key');
  }
  return normalized;
}

export function signMediaToken(params: {
  key: string;
  visibility: StorageVisibility;
  expiresAtSec: number;
}): string {
  const safeKey = sanitizeStorageKey(params.key);
  const payload = `${params.visibility}:${safeKey}:${params.expiresAtSec}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${params.expiresAtSec}.${sig}`;
}

export function verifyMediaToken(params: {
  key: string;
  visibility: StorageVisibility;
  token: string;
  nowSec?: number;
}): boolean {
  const parts = params.token.split('.');
  if (parts.length !== 2) return false;
  const expStr = parts[0];
  const sig = parts[1];
  if (!expStr || !sig) return false;
  const expiresAtSec = Number(expStr);
  if (!Number.isFinite(expiresAtSec)) return false;
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  if (nowSec > expiresAtSec) return false;

  const expectedToken = signMediaToken({
    key: params.key,
    visibility: params.visibility,
    expiresAtSec,
  });
  const expectedSig = expectedToken.split('.')[1] ?? '';
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export class LocalDiskStorageAdapter implements StorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(process.cwd(), baseDir ?? process.env.LOCAL_STORAGE_PATH ?? '.storage');
  }

  private resolvePath(key: string, visibility: StorageVisibility): string {
    const safeKey = sanitizeStorageKey(key);
    const folder = visibility === 'PUBLIC' ? 'public' : 'private';
    const target = path.resolve(this.baseDir, folder, safeKey);
    const root = path.resolve(this.baseDir, folder);
    if (!target.startsWith(root + path.sep) && target !== root) {
      throw new Error('Path traversal rejected');
    }
    return target;
  }

  async putObject(params: {
    key: string;
    visibility: StorageVisibility;
    body: Buffer;
    contentType: string;
  }): Promise<StoredObjectMeta> {
    const filePath = this.resolvePath(params.key, params.visibility);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, params.body);
    await fs.writeFile(`${filePath}.meta.json`, JSON.stringify({ contentType: params.contentType }));
    return {
      key: sanitizeStorageKey(params.key),
      visibility: params.visibility,
      contentType: params.contentType,
      bytes: params.body.length,
    };
  }

  async getObject(
    key: string,
    visibility: StorageVisibility,
  ): Promise<{ body: Buffer; contentType: string } | null> {
    const filePath = this.resolvePath(key, visibility);
    try {
      const body = await fs.readFile(filePath);
      let contentType = 'application/octet-stream';
      try {
        const metaRaw = await fs.readFile(`${filePath}.meta.json`, 'utf8');
        const meta = JSON.parse(metaRaw) as { contentType?: string };
        if (meta.contentType) contentType = meta.contentType;
      } catch {
        // Fallback extension detection
        if (key.endsWith('.webp')) contentType = 'image/webp';
        else if (key.endsWith('.avif')) contentType = 'image/avif';
        else if (key.endsWith('.png')) contentType = 'image/png';
        else if (key.endsWith('.jpg') || key.endsWith('.jpeg')) contentType = 'image/jpeg';
      }
      return { body, contentType };
    } catch {
      return null;
    }
  }

  async deleteObject(key: string, visibility: StorageVisibility): Promise<void> {
    const filePath = this.resolvePath(key, visibility);
    await fs.rm(filePath, { force: true });
    await fs.rm(`${filePath}.meta.json`, { force: true });
  }

  async copyObject(params: {
    sourceKey: string;
    sourceVisibility: StorageVisibility;
    destKey: string;
    destVisibility: StorageVisibility;
    contentType?: string;
  }): Promise<void> {
    const obj = await this.getObject(params.sourceKey, params.sourceVisibility);
    if (!obj) {
      throw new Error(`Source object not found: ${params.sourceVisibility}/${params.sourceKey}`);
    }
    await this.putObject({
      key: params.destKey,
      visibility: params.destVisibility,
      body: obj.body,
      contentType: params.contentType ?? obj.contentType,
    });
  }

  async getSignedUrl(params: {
    key: string;
    visibility: StorageVisibility;
    expiresInSeconds: number;
  }): Promise<string> {
    const safeKey = sanitizeStorageKey(params.key);
    const expiresAtSec = Math.floor(Date.now() / 1000) + params.expiresInSeconds;
    const token = signMediaToken({
      key: safeKey,
      visibility: params.visibility,
      expiresAtSec,
    });
    const visPath = params.visibility.toLowerCase();
    return `/api/v1/media/${visPath}/${safeKey}?token=${encodeURIComponent(token)}`;
  }

  getPublicUrl(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    return `/api/v1/media/public/${safeKey}`;
  }
}
