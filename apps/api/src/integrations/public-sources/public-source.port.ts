import type {
  ImportQuestionDto,
  ImportStimulusDto,
  ImportStudyResourceDto,
  PublicSourceName,
} from '@app/shared';

export interface GeneratedContentBatch {
  source: PublicSourceName;
  stimuli: ImportStimulusDto[];
  questions: ImportQuestionDto[];
  resources: ImportStudyResourceDto[];
}

export interface ContentSourcePort {
  readonly sourceName: PublicSourceName;
  fetchBatch(moduleSlug: string, count: number): Promise<GeneratedContentBatch>;
}
