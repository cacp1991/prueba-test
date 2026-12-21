import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class StartAttemptBodyDto {
  @IsString()
  moduleSlug!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  questionCount?: number;
}

export class SaveAnswerBodyDto {
  @IsUUID()
  itemId!: string;

  @IsOptional()
  @IsUUID()
  selectedOptionId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  essayResponse?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  timeSpentSeconds?: number;
}
