import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import type { AttemptStatus } from '@app/shared';

export class HistoryQueryDto {
  @IsOptional()
  @IsString()
  moduleSlug?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  minScore?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  maxScore?: number;

  @IsOptional()
  @IsIn(['in_progress', 'completed', 'expired'])
  status?: AttemptStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 10;
}

export class RetryAttemptBodyDto {
  @IsIn(['retry_full', 'retry_incorrect'])
  mode!: 'retry_full' | 'retry_incorrect';
}
