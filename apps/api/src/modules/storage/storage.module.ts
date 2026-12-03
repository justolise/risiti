import { Module } from '@nestjs/common';
import { env } from '../../config/env';
import { LocalStorageDriver } from './local-storage.driver';
import { S3StorageDriver } from './s3-storage.driver';
import { STORAGE_SERVICE } from './storage.interface';

@Module({
  providers: [
    {
      provide: STORAGE_SERVICE,
      useFactory: () => {
        if (env.STORAGE_DRIVER === 's3') {
          return new S3StorageDriver({
            bucket: env.STORAGE_BUCKET!,
            region: env.S3_REGION?.trim() || env.STORAGE_REGION!,
            endpoint: env.STORAGE_ENDPOINT!,
            forcePathStyle: env.S3_FORCE_PATH_STYLE,
            accessKeyId: env.STORAGE_ACCESS_KEY_ID!,
            secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY!,
            defaultExpiresInSeconds: env.STORAGE_SIGNED_URL_EXPIRES_SECONDS,
          });
        }
        return new LocalStorageDriver(env.STORAGE_LOCAL_DIR!);
      },
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
