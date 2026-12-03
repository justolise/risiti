import { BadRequestException, NotFoundException } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import type { Readable } from 'node:stream';
import type { PutObjectInput, StorageService } from './storage.interface';

export class LocalStorageDriver implements StorageService {
  readonly driver = 'local' as const;
  private readonly rootDir: string;

  constructor(localDir: string) {
    this.rootDir = path.resolve(localDir);
  }

  private resolveSafePath(key: string): string {
    const resolved = path.resolve(this.rootDir, key);
    if (!resolved.startsWith(this.rootDir + path.sep)) {
      throw new BadRequestException('Invalid storage key');
    }
    return resolved;
  }

  async put(input: PutObjectInput): Promise<void> {
    const target = this.resolveSafePath(input.key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, input.body);
  }

  async getSignedUrl(_key: string): Promise<string> {
    throw new Error('Local storage driver serves files via authenticated stream');
  }

  async getStream(key: string): Promise<Readable> {
    const target = this.resolveSafePath(key);
    try {
      await stat(target);
    } catch {
      throw new NotFoundException('Attachment file not found');
    }
    return createReadStream(target);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    try {
      await unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }
  }
}
