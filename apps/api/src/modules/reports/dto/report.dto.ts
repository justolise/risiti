import { Transform } from 'class-transformer';
import { IsIn, IsOptional, Matches } from 'class-validator';

const YYYY_MM_DD_RE = /^\d{4}-\d{2}-\d{2}$/;

const trimOrUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class ExposureReportQueryDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(YYYY_MM_DD_RE, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(YYYY_MM_DD_RE, { message: 'to must be YYYY-MM-DD' })
  to?: string;

  @IsOptional()
  @IsIn(['csv', 'json'])
  format?: 'csv' | 'json';
}
