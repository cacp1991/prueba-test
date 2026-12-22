import type {
  EssayEvaluationDto,
  ImportQuestionDto,
  ImportStimulusDto,
  QuestionType,
  StimulusContentType,
  StimulusMediaMetadataDto,
} from '@app/shared';
import type { VerifiedProjectMathSeed } from '../project-engine/project-math.engine.js';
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

export interface DomainGenerationInput {
  moduleSlug:
    | 'competencias-ciudadanas'
    | 'estudio-proyectual'
    | 'formulacion-proyectos-ingenieria'
    | 'ingles';
  sourceTag: string;
  title: string;
  bodyMarkdown: string;
  contentType?: StimulusContentType;
  mediaMetadata?: StimulusMediaMetadataDto;
  sourceCitation: string;
  sourceUrl?: string;
  license: string;
  questionCount?: number;
  questionType?: Exclude<QuestionType, 'essay'>;
  optionCount?: 3 | 4 | 8;
  partLabel?: string;
}

export interface VerifiedProjectMathInput {
  stimulus: ImportStimulusDto;
  seeds: VerifiedProjectMathSeed[];
  sourceTag: string;
}

export interface SoftwareDesignInput {
  sourceTag: string;
  topicTitle: string;
  contextText: string;
  sourceCitation: string;
  sourceUrl?: string;
  license: string;
  questionCount?: number;
}

export interface EssayPromptTopicInput {
  title: string;
  context: string;
  sourceCitation: string;
  sourceUrl?: string;
  license?: string;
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
  generateDomainQuestions(input: DomainGenerationInput): Promise<GeneratedReadingBatch>;
  generateVerifiedProjectMathQuestions(
    input: VerifiedProjectMathInput,
  ): Promise<GeneratedQuantitativeBatch>;
  generateSoftwareDesignQuestions(input: SoftwareDesignInput): Promise<GeneratedReadingBatch>;
  generateEssayPrompt(topic: EssayPromptTopicInput): Promise<GeneratedReadingBatch>;
  evaluateEssayWithRubric(
    essayText: string,
    promptMarkdown: string,
  ): Promise<EssayEvaluationDto>;
}
