export type StorageVisibility = 'PRIVATE' | 'PUBLIC';

export interface StoredObjectMeta {
  key: string;
  visibility: StorageVisibility;
  contentType: string;
  bytes: number;
}

export interface StorageAdapter {
  putObject(params: {
    key: string;
    visibility: StorageVisibility;
    body: Buffer;
    contentType: string;
  }): Promise<StoredObjectMeta>;
  getObject(key: string, visibility: StorageVisibility): Promise<{ body: Buffer; contentType: string } | null>;
  deleteObject(key: string, visibility: StorageVisibility): Promise<void>;
  copyObject(params: {
    sourceKey: string;
    sourceVisibility: StorageVisibility;
    destKey: string;
    destVisibility: StorageVisibility;
    contentType?: string;
  }): Promise<void>;
  getSignedUrl(params: {
    key: string;
    visibility: StorageVisibility;
    expiresInSeconds: number;
  }): Promise<string>;
  getPublicUrl(key: string): string;
}
