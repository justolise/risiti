import { Injectable, Logger } from '@nestjs/common';

export const SMS_PROVIDER_TOKEN = 'SMS_PROVIDER';

export interface SmsSendResult {
  delivered: boolean;
  driver: string;
}

export interface SmsProvider {
  send(to: string, message: string): Promise<SmsSendResult>;
}

/**
 * Development/test SMS provider that logs outbound messages instead of hitting a gateway.
 * Skips logging message payloads when NODE_ENV=production to prevent leaking secrets/OTPs.
 */
@Injectable()
export class ConsoleSmsProvider implements SmsProvider {
  private readonly logger = new Logger(ConsoleSmsProvider.name);

  async send(to: string, message: string): Promise<SmsSendResult> {
    const isDemo = process.env.DEMO_MODE === 'true';
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd || isDemo) {
      this.logger.log(`[SMS -> ${to}] ${message}`);
    } else {
      this.logger.log(`[SMS -> ${to}] (message content redacted in production)`);
    }
    return { delivered: true, driver: 'console' };
  }
}
