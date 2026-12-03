import { VOUCHER_STATUSES, type VoucherStatus } from '@risiti/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trimOrUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class ListVouchersQueryDto {
  @IsOptional()
  @IsIn(VOUCHER_STATUSES)
  status?: VoucherStatus;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsUUID()
  expenseId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class VoidVoucherDto {
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(5, { message: 'Please provide a reason of at least 5 characters.' })
  @MaxLength(500)
  reason: string;
}
