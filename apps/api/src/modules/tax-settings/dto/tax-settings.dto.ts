import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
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

const toDecimalString = ({ value }: { value: unknown }) => {
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.trim();
  return value;
};

export class CreateWhtRateDto {
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category: string;

  @Transform(toDecimalString)
  @IsString()
  rate: string;

  @IsOptional()
  @Transform(toDecimalString)
  @IsString()
  thresholdKes?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(240)
  note?: string;
}

export class UpdateWhtRateDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @Transform(toDecimalString)
  @IsString()
  rate?: string;

  @IsOptional()
  @Transform(toDecimalString)
  @IsString()
  thresholdKes?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(240)
  note?: string | null;
}

export class UpdateOrgSettingsDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @Matches(KRA_PIN_RE, { message: KRA_PIN_ERROR_MSG })
  kraPin?: string | null;

  @IsOptional()
  @Transform(toDecimalString)
  @IsString()
  corporateTaxRate?: string;
}
