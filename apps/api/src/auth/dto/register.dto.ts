import {
  BUSINESS_NAME_MAX_LENGTH,
  BUSINESS_NAME_MIN_LENGTH,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  KRA_PIN_ERROR_MESSAGE,
  KRA_PIN_REGEX,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type RegisterInput,
} from '@risiti/shared';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto implements RegisterInput {
  @IsString() @MinLength(FULL_NAME_MIN_LENGTH) @MaxLength(FULL_NAME_MAX_LENGTH)
  fullName: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, { message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` })
  @MaxLength(PASSWORD_MAX_LENGTH)
  password: string;

  @IsString() @MinLength(BUSINESS_NAME_MIN_LENGTH) @MaxLength(BUSINESS_NAME_MAX_LENGTH)
  businessName: string;

  @IsOptional()
  @Matches(KRA_PIN_REGEX, { message: KRA_PIN_ERROR_MESSAGE })
  kraPin?: string;
}
