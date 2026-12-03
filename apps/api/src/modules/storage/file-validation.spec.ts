import { BadRequestException } from '@nestjs/common';
import { MAX_ATTACHMENT_BYTES, validateAttachmentFile } from './file-validation';

describe('validateAttachmentFile', () => {
  it('accepts valid PDF, JPEG, PNG, and WEBP magic bytes matching mimetype', () => {
    const pdf = Buffer.from('%PDF-1.4\n...');
    expect(validateAttachmentFile({ buffer: pdf, mimetype: 'application/pdf', size: pdf.length })).toEqual({
      mimeType: 'application/pdf',
      ext: 'pdf',
    });

    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(validateAttachmentFile({ buffer: jpg, mimetype: 'image/jpeg', size: jpg.length })).toEqual({
      mimeType: 'image/jpeg',
      ext: 'jpg',
    });

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(validateAttachmentFile({ buffer: png, mimetype: 'image/png', size: png.length })).toEqual({
      mimeType: 'image/png',
      ext: 'png',
    });

    const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP');
    expect(validateAttachmentFile({ buffer: webp, mimetype: 'image/webp', size: webp.length })).toEqual({
      mimeType: 'image/webp',
      ext: 'webp',
    });
  });

  it('rejects missing files, > 5MB files, spoofing MIME types, and unsupported formats', () => {
    expect(() => validateAttachmentFile(undefined)).toThrow(BadRequestException);

    const pdf = Buffer.from('%PDF-1.4');
    expect(() =>
      validateAttachmentFile({ buffer: pdf, mimetype: 'image/png', size: pdf.length }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateAttachmentFile({
        buffer: pdf,
        mimetype: 'application/pdf',
        size: MAX_ATTACHMENT_BYTES + 1,
      }),
    ).toThrow(BadRequestException);

    const txt = Buffer.from('hello world');
    expect(() =>
      validateAttachmentFile({ buffer: txt, mimetype: 'text/plain', size: txt.length }),
    ).toThrow(BadRequestException);
  });
});
