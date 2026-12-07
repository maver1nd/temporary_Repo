import { LocalDiskStorageAdapter } from './local';
import { S3StorageAdapter } from './s3';
import type { StorageAdapter } from './types';

export type { StorageAdapter, StorageVisibility, StoredObjectMeta } from './types';
export {
  LocalDiskStorageAdapter,
  sanitizeStorageKey,
  signMediaToken,
  verifyMediaToken,
} from './local';
export { S3StorageAdapter } from './s3';

const globalForStorage = globalThis as unknown as {
  storageAdapter: StorageAdapter | undefined;
};

export function createStorageAdapter(): StorageAdapter {
  const isProd = process.env.NODE_ENV === 'production';
  const driver = process.env.STORAGE_DRIVER ?? (isProd ? 's3' : 'local');

  if (isProd && driver !== 's3') {
    throw new Error(
      'Local disk storage is only allowed in local development. Set STORAGE_DRIVER=s3 and S3_* env vars in production.',
    );
  }

  if (driver === 's3') {
    if (!process.env.S3_PRIVATE_BUCKET || !process.env.S3_PUBLIC_BUCKET) {
      throw new Error(
        'S3_PRIVATE_BUCKET and S3_PUBLIC_BUCKET must be set when STORAGE_DRIVER=s3.',
      );
    }
    return new S3StorageAdapter();
  }

  return new LocalDiskStorageAdapter();
}

export const storage: StorageAdapter = globalForStorage.storageAdapter ?? createStorageAdapter();

if (process.env.NODE_ENV !== 'production') {
  globalForStorage.storageAdapter = storage;
}
