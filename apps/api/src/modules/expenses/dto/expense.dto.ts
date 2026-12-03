import {
  ATTACHMENT_KINDS,
  DOC_STATUSES,
  EXPENSE_CATEGORIES,
  type DocStatus,
  type ExpenseCategory,
} from '@risiti/shared';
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

const trimOrNull = ({ value }: { value: unknown }) => {
  if (value === null) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export class CreateExpenseDto {
  @IsUUID()
  supplierId: string;

  @IsDateString()
  date: string;

  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(240)
  description: string;

  @IsIn(EXPENSE_CATEGORIES)
  category: ExpenseCategory;

  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value))
  @IsString()
  amount: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(80)
  etimsInvoiceNo?: string;
}

export class UpdateExpenseDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(240)
  description?: string;

  @IsOptional()
  @IsIn(EXPENSE_CATEGORIES)
  category?: ExpenseCategory;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value))
  @IsString()
  amount?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(80)
  etimsInvoiceNo?: string | null;
}

export class ListExpensesQueryDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(DOC_STATUSES)
  status?: DocStatus;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsIn(EXPENSE_CATEGORIES)
  category?: ExpenseCategory;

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

export class UploadAttachmentBodyDto {
  @IsIn(ATTACHMENT_KINDS)
  kind: (typeof ATTACHMENT_KINDS)[number];
}
