import { PAYMENT_METHODS, type PaymentMethod } from '@risiti/shared';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

const trimOrUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class CreatePaymentDto {
  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @Transform(({ value }) =>
    typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  amount: string;

  @IsDateString()
  paidAt: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? (value.trim() === '' ? undefined : value.trim().toUpperCase()) : value,
  )
  @IsString()
  @MaxLength(32)
  mpesaReceipt?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(500)
  note?: string;
}
