import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import type {
  QuantitativeDatasetInput,
  VerifiedQuantitativeSeed,
} from '../quantitative-engine/quantitative-math.engine.js';

export const AI_QUESTION_GENERATOR_PORT = Symbol('AI_QUESTION_GENERATOR_PORT');

export interface RawPassageInput {
  title: string;
  bodyText: string;
  sourceCitation: string;
  sourceUrl?: string;
  license: string;
  sourceTag: 'gutendex' | 'openalex';
}

export interface GeneratedReadingBatch {
  provider: 'gemini' | 'groq';
  stimulus: ImportStimulusDto;
  questions: ImportQuestionDto[];
}

export interface GeneratedQuantitativeBatch {
  provider: 'gemini' | 'groq';
  stimulus: ImportStimulusDto;
  questions: ImportQuestionDto[];
  aiAcceptedCount: number;
  tsFallbackCount: number;
}

export interface AiQuestionGeneratorPort {
  isConfigured(): boolean;
  generateCriticalReadingQuestions(
    passage: RawPassageInput,
    questionCount?: number,
  ): Promise<GeneratedReadingBatch>;
  generateQuantitativeQuestions(
    dataset: QuantitativeDatasetInput,
    verifiedSeeds: VerifiedQuantitativeSeed[],
    questionCount?: number,
  ): Promise<GeneratedQuantitativeBatch>;
}
