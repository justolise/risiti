import { Global, Module } from '@nestjs/common';
import { env } from '../config/env';
import { KRA_ADAPTER_TOKEN, LiveKraAdapterStub, MockKraAdapter } from './kra/kra.adapter';
import { ConsoleSmsProvider, SMS_PROVIDER_TOKEN } from './sms/sms.provider';

@Global()
@Module({
  providers: [
    {
      provide: KRA_ADAPTER_TOKEN,
      useFactory: () => {
        if (env.KRA_ADAPTER === 'live') {
          return new LiveKraAdapterStub();
        }
        return new MockKraAdapter(env.NODE_ENV);
      },
    },
    {
      provide: SMS_PROVIDER_TOKEN,
      useFactory: () => new ConsoleSmsProvider(),
    },
  ],
  exports: [KRA_ADAPTER_TOKEN, SMS_PROVIDER_TOKEN],
})
export class AdaptersModule {}
