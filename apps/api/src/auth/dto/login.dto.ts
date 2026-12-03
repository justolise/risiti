import type { LoginInput } from '@risiti/shared';
import { IsEmail, IsString } from 'class-validator';

export class LoginDto implements LoginInput {
  @IsEmail() email: string;
  @IsString() password: string;
}
