import type {
  DifficultyLevel,
  QuestionType,
  StimulusContentType,
  StimulusMediaMetadataDto,
} from './attempts.contracts.js';
import type { ResourceType } from './modules.contracts.js';

export type PublicSourceName =
  | 'parametric'
  | 'wikipedia'
  | 'wikipedia_en'
  | 'datamuse'
  | 'openalex'
  | 'gutendex'
  | 'worldbank'
  | 'datosgov'
  | 'openmeteo'
  | 'constitution'
  | 'wikimedia'
  | 'debate'
  | 'software_standards';

export interface ImportQuestionOptionDto {
  label: string;
  contentMarkdown: string;
  isCorrect: boolean;
  explanation: string;
}

export interface ImportStimulusDto {
  clientKey?: string;
  title: string;
  contentType: StimulusContentType;
  bodyMarkdown: string;
  mediaMetadata?: StimulusMediaMetadataDto;
  sourceCitation?: string;
  sourceUrl?: string;
  license?: string;
}

export interface ImportQuestionDto {
  competencyName: string;
  stimulusKey?: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  promptMarkdown: string;
  generalExplanation: string;
  studyTip?: string;
  origin?: 'curated' | 'parametric' | 'public_api';
  fingerprint: string;
  rubricJson?: Record<string, unknown>;
  options: ImportQuestionOptionDto[];
}

export interface ImportStudyResourceDto {
  competencyName?: string;
  title: string;
  resourceType: ResourceType;
  url: string;
  authorOrSource: string;
  license: string;
  summary: string;
  isOfficial?: boolean;
}

export interface ImportContentPayloadDto {
  moduleSlug: string;
  stimuli?: ImportStimulusDto[];
  questions?: ImportQuestionDto[];
  resources?: ImportStudyResourceDto[];
}

export interface IngestionResultDto {
  source: string;
  moduleSlug: string;
  status: 'success' | 'partial' | 'failed';
  itemsCreated: number;
  itemsSkipped: number;
  message: string;
}
