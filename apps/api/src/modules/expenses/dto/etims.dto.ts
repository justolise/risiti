import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class VerifyEtimsDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'eTIMS invoice number is required' })
  @MinLength(4, { message: 'eTIMS invoice number is too short' })
  @MaxLength(40, { message: 'eTIMS invoice number is too long' })
  invoiceNo!: string;
}
