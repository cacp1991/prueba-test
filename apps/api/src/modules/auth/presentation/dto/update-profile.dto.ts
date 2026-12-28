import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateProfileRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^(avatar:(leaf|book|sparkles)|https:\/\/[^\s"'<>]+)$/, {
    message: 'avatarUrl must be an allowed avatar preset or a valid https URL',
  })
  avatarUrl?: string;
}
