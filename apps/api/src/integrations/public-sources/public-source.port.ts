import type {
  ImportQuestionDto,
  ImportStimulusDto,
  ImportStudyResourceDto,
  PublicSourceName,
} from '@app/shared';
import type { GenerationContext } from '../ai-generator/question-similarity.util.js';

export interface GeneratedContentBatch {
  source: PublicSourceName;
  stimuli: ImportStimulusDto[];
  questions: ImportQuestionDto[];
  resources: ImportStudyResourceDto[];
}

export interface ContentSourcePort {
  readonly sourceName: PublicSourceName;
  fetchBatch(
    moduleSlug: string,
    count: number,
    context?: GenerationContext,
  ): Promise<GeneratedContentBatch>;
}
