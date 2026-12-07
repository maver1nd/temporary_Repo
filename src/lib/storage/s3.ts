import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl as presignS3 } from '@aws-sdk/s3-request-presigner';
import { sanitizeStorageKey } from './local';
import type { StorageAdapter, StorageVisibility, StoredObjectMeta } from './types';

export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client;
  private readonly privateBucket: string;
  private readonly publicBucket: string;
  private readonly publicCdnUrl: string;

  constructor() {
    this.privateBucket = process.env.S3_PRIVATE_BUCKET ?? 'tecktrek-private';
    this.publicBucket = process.env.S3_PUBLIC_BUCKET ?? 'tecktrek-public';
    this.publicCdnUrl = (process.env.S3_PUBLIC_CDN_URL ?? '').replace(/\/+$/, '');
    this.client = new S3Client({
      region: process.env.S3_REGION ?? 'ap-south-1',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials:
        process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
          ? {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
            }
          : undefined,
    });
  }

  private bucketFor(visibility: StorageVisibility): string {
    return visibility === 'PUBLIC' ? this.publicBucket : this.privateBucket;
  }

  async putObject(params: {
    key: string;
    visibility: StorageVisibility;
    body: Buffer;
    contentType: string;
  }): Promise<StoredObjectMeta> {
    const safeKey = sanitizeStorageKey(params.key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketFor(params.visibility),
        Key: safeKey,
        Body: params.body,
        ContentType: params.contentType,
        CacheControl:
          params.visibility === 'PUBLIC'
            ? 'public, max-age=31536000, immutable'
            : 'private, no-store',
      }),
    );
    return {
      key: safeKey,
      visibility: params.visibility,
      contentType: params.contentType,
      bytes: params.body.length,
    };
  }

  async getObject(
    key: string,
    visibility: StorageVisibility,
  ): Promise<{ body: Buffer; contentType: string } | null> {
    const safeKey = sanitizeStorageKey(key);
    try {
      const resp = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucketFor(visibility),
          Key: safeKey,
        }),
      );
      if (!resp.Body) return null;
      const bytes = await resp.Body.transformToByteArray();
      return {
        body: Buffer.from(bytes),
        contentType: resp.ContentType ?? 'application/octet-stream',
      };
    } catch {
      return null;
    }
  }

  async deleteObject(key: string, visibility: StorageVisibility): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketFor(visibility),
        Key: safeKey,
      }),
    );
  }

  async copyObject(params: {
    sourceKey: string;
    sourceVisibility: StorageVisibility;
    destKey: string;
    destVisibility: StorageVisibility;
    contentType?: string;
  }): Promise<void> {
    const safeSrc = sanitizeStorageKey(params.sourceKey);
    const safeDst = sanitizeStorageKey(params.destKey);
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucketFor(params.destVisibility),
        CopySource: `${this.bucketFor(params.sourceVisibility)}/${safeSrc}`,
        Key: safeDst,
        ContentType: params.contentType,
        MetadataDirective: params.contentType ? 'REPLACE' : 'COPY',
      }),
    );
  }

  async getSignedUrl(params: {
    key: string;
    visibility: StorageVisibility;
    expiresInSeconds: number;
  }): Promise<string> {
    const safeKey = sanitizeStorageKey(params.key);
    const cmd = new GetObjectCommand({
      Bucket: this.bucketFor(params.visibility),
      Key: safeKey,
    });
    return presignS3(this.client, cmd, { expiresIn: params.expiresInSeconds });
  }

  getPublicUrl(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    if (this.publicCdnUrl) {
      return `${this.publicCdnUrl}/${safeKey}`;
    }
    return `/api/v1/media/public/${safeKey}`;
  }
}
