import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export interface ValidatedAttachmentFile {
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'pdf' | 'jpg' | 'png' | 'webp';
}

function detectFileSignature(buffer: Buffer): ValidatedAttachmentFile | null {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    return { mimeType: 'application/pdf', ext: 'pdf' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return null;
}

function normalizeDeclaredMime(mimetype: string): string {
  const lower = mimetype.toLowerCase().trim();
  return lower === 'image/jpg' ? 'image/jpeg' : lower;
}

export function validateAttachmentFile(
  file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'size'> | undefined,
): ValidatedAttachmentFile {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException('Please attach a file.');
  }
  if (file.size > MAX_ATTACHMENT_BYTES || file.buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new BadRequestException('File is too large. Maximum size is 5 MB.');
  }

  const detected = detectFileSignature(file.buffer);
  if (!detected) {
    throw new BadRequestException('Only PDF, JPG, PNG, and WEBP files are allowed.');
  }

  const declared = normalizeDeclaredMime(file.mimetype || '');
  if (declared !== detected.mimeType) {
    throw new BadRequestException('File contents do not match the declared file type.');
  }

  return detected;
}

export function buildStorageKey(
  orgId: string,
  entity: 'suppliers' | 'expenses',
  entityId: string,
  ext: string,
): string {
  return `org/${orgId}/${entity}/${entityId}/${randomUUID()}.${ext}`;
}
