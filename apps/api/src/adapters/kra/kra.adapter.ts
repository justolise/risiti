import { Injectable, NotImplementedException } from '@nestjs/common';
import type { KraVerifyResult, KraVerifyStatus } from '@risiti/shared';
import { KRA_PIN_RE } from '../../common/validators';

export const KRA_ADAPTER_TOKEN = 'KRA_ADAPTER';

export interface VerifyInvoiceInput {
  supplierPin: string;
  invoiceNo: string;
  amount: string;
}

export interface VerifyInvoiceOutput {
  status: KraVerifyStatus;
  checkedAt: Date;
}

export interface VerifyPinOutput {
  valid: boolean;
  registeredName?: string;
}

export interface KraAdapter {
  verifyInvoice(input: VerifyInvoiceInput): Promise<VerifyInvoiceOutput>;
  verifyPin(pin: string): Promise<VerifyPinOutput>;
}

/**
 * Converts an adapter verification result to the shared JSON wire format.
 */
export function toKraVerifyResult(result: VerifyInvoiceOutput): KraVerifyResult {
  return {
    status: result.status,
    checkedAt: result.checkedAt.toISOString(),
  };
}

/**
 * Deterministic local/test adapter simulating KRA eTIMS verification rules.
 */
@Injectable()
export class MockKraAdapter implements KraAdapter {
  private readonly delayMs: number;

  constructor(nodeEnv: string = process.env.NODE_ENV ?? 'test') {
    this.delayMs = nodeEnv === 'development' ? 600 : 0;
  }

  private async maybeDelay(): Promise<void> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
  }

  async verifyInvoice(input: VerifyInvoiceInput): Promise<VerifyInvoiceOutput> {
    await this.maybeDelay();
    const checkedAt = new Date();
    const cleanPin = input.supplierPin.trim().toUpperCase();
    const cleanInvoice = input.invoiceNo.trim().toUpperCase();

    if (!KRA_PIN_RE.test(cleanPin)) {
      return { status: 'PIN_MISMATCH', checkedAt };
    }
    if (cleanInvoice.endsWith('0')) {
      return { status: 'NOT_FOUND', checkedAt };
    }
    if (cleanInvoice.endsWith('9')) {
      return { status: 'AMOUNT_MISMATCH', checkedAt };
    }
    return { status: 'VERIFIED', checkedAt };
  }

  async verifyPin(pin: string): Promise<VerifyPinOutput> {
    await this.maybeDelay();
    const cleanPin = pin.trim().toUpperCase();
    if (!KRA_PIN_RE.test(cleanPin)) {
      return { valid: false };
    }
    return {
      valid: true,
      registeredName: `Demo KRA Taxpayer (${cleanPin})`,
    };
  }
}

/**
 * Placeholder for future live KRA GavaConnect / TIMS integration.
 */
@Injectable()
export class LiveKraAdapterStub implements KraAdapter {
  async verifyInvoice(_input: VerifyInvoiceInput): Promise<VerifyInvoiceOutput> {
    throw new NotImplementedException('Live KRA eTIMS integration is not implemented yet');
  }

  async verifyPin(_pin: string): Promise<VerifyPinOutput> {
    throw new NotImplementedException('Live KRA PIN verification is not implemented yet');
  }
}
