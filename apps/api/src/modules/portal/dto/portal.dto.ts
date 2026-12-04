import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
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

export const PORTAL_DOCUMENT_KINDS = ['PIN_CERT', 'SUPPLIER_ID'] as const;
export type PortalDocumentKind = (typeof PORTAL_DOCUMENT_KINDS)[number];

export class UpdatePortalProfileDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsEmail({}, { message: 'Enter a valid email address' })
  email?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Matches(KRA_PIN_RE, { message: KRA_PIN_ERROR_MSG })
  kraPin?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MinLength(5, { message: 'National ID looks too short' })
  @MaxLength(32)
  nationalId?: string | null;

  @IsOptional()
  @IsBoolean()
  etimsReady?: boolean;

  @IsOptional()
  @IsBoolean()
  consent?: boolean;
}

export class UploadPortalDocumentDto {
  @IsIn(PORTAL_DOCUMENT_KINDS, {
    message: 'Document type must be PIN_CERT or SUPPLIER_ID',
  })
  kind!: PortalDocumentKind;
}

export class AcceptPortalVoucherDto {
  @Transform(trimOrUndefined)
  @IsString()
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit verification code' })
  code!: string;

  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2, { message: 'Enter your full name to accept the voucher' })
  @MaxLength(120)
  acceptedByName!: string;
}

export class SubmitPortalEtimsDto {
  @IsUUID('4', { message: 'Select an expense to link' })
  expenseId!: string;

  @Transform(trimOrUndefined)
  @IsString()
  @IsNotEmpty({ message: 'eTIMS invoice number is required' })
  @MinLength(4, { message: 'eTIMS invoice number is too short' })
  @MaxLength(40, { message: 'eTIMS invoice number is too long' })
  invoiceNo!: string;
}
