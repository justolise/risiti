import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

const YYYY_MM_DD_RE = /^\d{4}-\d{2}-\d{2}$/;

const trimOrUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class DashboardRangeQueryDto {
  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(YYYY_MM_DD_RE, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(YYYY_MM_DD_RE, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}

export class DashboardTrendQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  months?: number;
}

export class DashboardTopSuppliersQueryDto extends DashboardRangeQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(25)
  limit?: number;
}

export class DashboardActionQueueQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
