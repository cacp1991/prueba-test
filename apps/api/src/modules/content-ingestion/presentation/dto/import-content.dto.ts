import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  DifficultyLevel,
  QuestionType,
  ResourceType,
  StimulusContentType,
  StimulusMediaMetadataDto,
} from '@app/shared';

class ImportOptionDto {
  @IsString() label!: string;
  @IsString() contentMarkdown!: string;
  @IsBoolean() isCorrect!: boolean;
  @IsString() explanation!: string;
}

class ImportStimulusBodyDto {
  @IsOptional() @IsString() clientKey?: string;
  @IsString() title!: string;
  @IsIn(['text', 'table', 'diagram', 'conversation', 'prompt']) contentType!: StimulusContentType;
  @IsString() bodyMarkdown!: string;
  @IsOptional() @IsObject() mediaMetadata?: StimulusMediaMetadataDto;
  @IsOptional() @IsString() sourceCitation?: string;
  @IsOptional() @IsString() sourceUrl?: string;
  @IsOptional() @IsString() license?: string;
}

class ImportQuestionBodyDto {
  @IsString() competencyName!: string;
  @IsOptional() @IsString() stimulusKey?: string;
  @IsIn(['single_choice', 'matching', 'cloze', 'essay']) questionType!: QuestionType;
  @IsIn(['low', 'medium', 'high']) difficulty!: DifficultyLevel;
  @IsString() promptMarkdown!: string;
  @IsString() generalExplanation!: string;
  @IsOptional() @IsString() studyTip?: string;
  @IsOptional() @IsIn(['curated', 'parametric', 'public_api']) origin?: 'curated' | 'parametric' | 'public_api';
  @IsString() fingerprint!: string;
  @IsOptional() @IsObject() rubricJson?: Record<string, unknown>;
  @IsArray() @ValidateNested({ each: true }) @Type(() => ImportOptionDto) options!: ImportOptionDto[];
}

class ImportResourceBodyDto {
  @IsOptional() @IsString() competencyName?: string;
  @IsString() title!: string;
  @IsIn(['reading', 'video', 'audio', 'forum']) resourceType!: ResourceType;
  @IsString() url!: string;
  @IsString() authorOrSource!: string;
  @IsString() license!: string;
  @IsString() summary!: string;
  @IsOptional() @IsBoolean() isOfficial?: boolean;
}

export class ImportContentBodyDto {
  @IsString() moduleSlug!: string;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ImportStimulusBodyDto)
  stimuli?: ImportStimulusBodyDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ImportQuestionBodyDto)
  questions?: ImportQuestionBodyDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ImportResourceBodyDto)
  resources?: ImportResourceBodyDto[];
}

export class SyncPublicSourceBodyDto {
  @IsString() moduleSlug!: string;
  @IsOptional() @IsInt() @Min(1) @Max(5) count?: number;
}
