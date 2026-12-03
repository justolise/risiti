import type { Readable } from 'node:stream';

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');

export interface PutObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StorageService {
  readonly driver: 'local' | 's3';
  put(input: PutObjectInput): Promise<void>;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  getStream?(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
}
