import 'dotenv/config';
import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.string().min(1, 'NODE_ENV is required'),
    HOST: z.string().min(1, 'HOST is required'),
    PORT: z.coerce.number().int().positive(),
    API_PREFIX: z.string().min(1, 'API_PREFIX is required'),
    WEB_ORIGIN: z.string().min(1, 'WEB_ORIGIN is required'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
    JWT_EXPIRES_IN: z.string().min(1, 'JWT_EXPIRES_IN is required'),
    FIELD_ENCRYPTION_KEY: z
      .string()
      .min(1, 'FIELD_ENCRYPTION_KEY is required')
      .refine((value) => {
        try {
          return Buffer.from(value, 'base64').length === 32;
        } catch {
          return false;
        }
      }, 'FIELD_ENCRYPTION_KEY must be base64-encoded 32 bytes'),
    STORAGE_DRIVER: z.enum(['local', 's3']),
    STORAGE_LOCAL_DIR: z.string().optional(),
    STORAGE_BUCKET: z.string().optional(),
    STORAGE_REGION: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val !== 'false'),
    STORAGE_ENDPOINT: z.string().optional(),
    STORAGE_ACCESS_KEY_ID: z.string().optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
    STORAGE_SIGNED_URL_EXPIRES_SECONDS: z.coerce.number().int().positive(),
    PORTAL_BASE_URL: z.string().url('PORTAL_BASE_URL must be a valid URL'),
    KRA_ADAPTER: z.enum(['mock', 'live']),
    SMS_DRIVER: z.enum(['console']),
    REMINDERS_ENABLED: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true'),
    DEMO_JOBS_ENABLED: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true'),
    DEMO_MODE: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
    DATABASE_URL_TEST: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.STORAGE_DRIVER === 'local') {
      if (!data.STORAGE_LOCAL_DIR || data.STORAGE_LOCAL_DIR.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_LOCAL_DIR'],
          message: 'STORAGE_LOCAL_DIR is required when STORAGE_DRIVER=local',
        });
      }
    }
    if (data.STORAGE_DRIVER === 's3') {
      const region = data.S3_REGION?.trim() || data.STORAGE_REGION?.trim();
      if (!region) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_REGION'],
          message: 'S3_REGION or STORAGE_REGION is required when STORAGE_DRIVER=s3',
        });
      }
      const requiredS3Fields = [
        'STORAGE_BUCKET',
        'STORAGE_ENDPOINT',
        'STORAGE_ACCESS_KEY_ID',
        'STORAGE_SECRET_ACCESS_KEY',
      ] as const;
      for (const field of requiredS3Fields) {
        if (!data[field] || data[field].trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when STORAGE_DRIVER=s3`,
          });
        }
      }
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
