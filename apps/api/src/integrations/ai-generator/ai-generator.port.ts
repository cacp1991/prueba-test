import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import type {
  QuantitativeDatasetInput,
  VerifiedQuantitativeSeed,
} from '../quantitative-engine/quantitative-math.engine.js';
import type { GenerationContext } from './question-similarity.util.js';

export type { GenerationContext };

export const AI_QUESTION_GENERATOR_PORT = Symbol('AI_QUESTION_GENERATOR_PORT');

export interface RawPassageInput {
  title: string;
  bodyText: string;
  sourceCitation: string;
  sourceUrl?: string;
  license: string;
  sourceTag: 'gutendex' | 'openalex';
}

export type AiProviderName = 'gemini' | 'groq' | 'openrouter';

export interface GeneratedReadingBatch {
  provider: AiProviderName;
  stimulus: ImportStimulusDto;
  questions: ImportQuestionDto[];
}

export interface GeneratedQuantitativeBatch {
  provider: AiProviderName;
  stimulus: ImportStimulusDto;
  questions: ImportQuestionDto[];
  aiAcceptedCount: number;
  tsFallbackCount: number;
}

export interface GeneratedExpertModuleBatch {
  provider: AiProviderName;
  stimuli: ImportStimulusDto[];
  questions: ImportQuestionDto[];
}

export interface AiQuestionGeneratorPort {
  isConfigured(): boolean;
  generateCriticalReadingQuestions(
    passage: RawPassageInput,
    questionCount?: number,
    context?: GenerationContext,
  ): Promise<GeneratedReadingBatch>;
  generateQuantitativeQuestions(
    dataset: QuantitativeDatasetInput,
    verifiedSeeds: VerifiedQuantitativeSeed[],
    questionCount?: number,
    context?: GenerationContext,
  ): Promise<GeneratedQuantitativeBatch>;
  generateExpertModuleQuestions(
    moduleSlug: string,
    questionCount?: number,
    context?: GenerationContext,
  ): Promise<GeneratedExpertModuleBatch>;
}
