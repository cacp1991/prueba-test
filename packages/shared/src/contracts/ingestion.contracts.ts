import type { DifficultyLevel, QuestionType, StimulusContentType } from './attempts.contracts.js';
import type { ResourceType } from './modules.contracts.js';

export type PublicSourceName =
  | 'parametric'
  | 'wikipedia'
  | 'datamuse'
  | 'openalex'
  | 'gutendex'
  | 'worldbank'
  | 'datosgov'
  | 'openmeteo'
  | 'ai_expert';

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
