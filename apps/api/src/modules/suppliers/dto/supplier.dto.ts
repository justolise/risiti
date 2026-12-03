import {
  SUPPLIER_ATTACHMENT_KINDS,
  SUPPLIER_STATUSES,
  type SupplierStatus,
} from '@risiti/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { KRA_PIN_ERROR_MSG, KRA_PIN_RE } from '../../../common/validators';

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

export class CreateSupplierDto {
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(9)
  @MaxLength(20)
  phone: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEmail()
  email?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(KRA_PIN_RE, { message: KRA_PIN_ERROR_MSG })
  kraPin?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(32)
  nationalId?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsIn(SUPPLIER_STATUSES)
  status?: SupplierStatus;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  etimsReady?: boolean;
}

export class UpdateSupplierDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(9)
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @Matches(KRA_PIN_RE, { message: KRA_PIN_ERROR_MSG })
  kraPin?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(32)
  nationalId?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(80)
  category?: string | null;

  @IsOptional()
  @IsIn(SUPPLIER_STATUSES)
  status?: SupplierStatus;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  etimsReady?: boolean;
}

export class ListSuppliersQueryDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(SUPPLIER_STATUSES)
  status?: SupplierStatus;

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

export class UploadSupplierAttachmentDto {
  @IsIn(SUPPLIER_ATTACHMENT_KINDS)
  kind: (typeof SUPPLIER_ATTACHMENT_KINDS)[number];
}

export class CreateSupplierInviteDto {
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  sendSms?: boolean;
}
