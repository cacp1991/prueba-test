import type { ModuleCategory, StudyResourceDto } from './modules.contracts.js';

export type AttemptMode = 'random' | 'retry_full' | 'retry_incorrect';

export type AttemptStatus = 'in_progress' | 'completed' | 'expired';

export type QuestionType = 'single_choice' | 'matching' | 'cloze' | 'essay';

export type DifficultyLevel = 'low' | 'medium' | 'high';

export type StimulusContentType = 'text' | 'table' | 'diagram' | 'conversation' | 'prompt';

export interface StartAttemptRequestDto {
  moduleSlug: string;
  questionCount?: number;
}

export interface StimulusMediaMetadataDto {
  imageUrl?: string;
  imageAlt?: string;
  imageCaption?: string;
}

export interface AttemptStimulusDto {
  id: string;
  title: string;
  contentType: StimulusContentType;
  bodyMarkdown: string;
  mediaMetadata?: StimulusMediaMetadataDto | null;
  sourceCitation: string | null;
  sourceUrl: string | null;
  license: string | null;
}

/**
 * Option returned while an attempt is in progress.
 * NEVER exposes isCorrect or explanation to prevent client-side cheating.
 */
export interface AttemptOptionDto {
  id: string;
  label: string;
  contentMarkdown: string;
}

export interface AttemptQuestionDto {
  itemId: string;
  questionId: string;
  itemOrder: number;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  competencyName: string;
  promptMarkdown: string;
  stimulus: AttemptStimulusDto | null;
  options: AttemptOptionDto[];
  selectedOptionId: string | null;
  essayResponse: string | null;
  timeSpentSeconds: number;
}

export interface AttemptSessionDto {
  id: string;
  moduleId: string;
  moduleSlug: string;
  moduleName: string;
  moduleCategory: ModuleCategory;
  supportsEssay: boolean;
  parentAttemptId: string | null;
  mode: AttemptMode;
  status: AttemptStatus;
  totalQuestions: number;
  durationSeconds: number;
  timeLimitSeconds: number;
  startedAt: string;
  questions: AttemptQuestionDto[];
}

export interface SaveAnswerRequestDto {
  itemId: string;
  selectedOptionId?: string | null;
  essayResponse?: string | null;
  timeSpentSeconds?: number;
}

export interface EssayDimensionScoreDto {
  dimension: 'forma_expresion' | 'planteamiento_definido' | 'organizacion_texto';
  label: string;
  score: number;
  feedback: string;
}

export interface EssayEvaluationDto {
  overallScore: number;
  wordCount: number;
  paragraphCount: number;
  dimensions: EssayDimensionScoreDto[];
  recommendations: string[];
}

export interface ReviewedOptionDto extends AttemptOptionDto {
  isCorrect: boolean;
  explanation: string;
}

export interface ReviewedQuestionDto {
  itemId: string;
  questionId: string;
  itemOrder: number;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  competencyName: string;
  affirmation: string;
  promptMarkdown: string;
  generalExplanation: string;
  studyTip: string | null;
  stimulus: AttemptStimulusDto | null;
  options: ReviewedOptionDto[];
  selectedOptionId: string | null;
  correctOptionId: string | null;
  essayResponse: string | null;
  essayEvaluation: EssayEvaluationDto | null;
  isCorrect: boolean | null;
  timeSpentSeconds: number;
}

export interface CompetencyBreakdownDto {
  competencyName: string;
  total: number;
  correct: number;
  percentage: number;
}

export interface AttemptComparisonDto {
  parentAttemptId: string;
  parentScore: number;
  currentScore: number;
  delta: number;
}

export interface AttemptReviewDto {
  id: string;
  moduleId: string;
  moduleSlug: string;
  moduleName: string;
  moduleCategory: ModuleCategory;
  supportsEssay: boolean;
  parentAttemptId: string | null;
  mode: AttemptMode;
  status: AttemptStatus;
  totalQuestions: number;
  correctCount: number;
  scorePercentage: number;
  durationSeconds: number;
  timeLimitSeconds: number;
  startedAt: string;
  completedAt: string | null;
  competencyBreakdown: CompetencyBreakdownDto[];
  comparison: AttemptComparisonDto | null;
  questions: ReviewedQuestionDto[];
  studyResources: StudyResourceDto[];
}

export interface AttemptHistoryItemDto {
  id: string;
  moduleId: string;
  moduleSlug: string;
  moduleName: string;
  parentAttemptId: string | null;
  mode: AttemptMode;
  status: AttemptStatus;
  totalQuestions: number;
  correctCount: number;
  scorePercentage: number;
  durationSeconds: number;
  startedAt: string;
  completedAt: string | null;
  hasIncorrectItems: boolean;
}

export interface HistoryOverviewDto {
  totalAttempts: number;
  completedAttempts: number;
  averageScore: number | null;
  bestModuleName: string | null;
  bestModuleScore: number | null;
}

export interface PaginatedHistoryDto {
  items: AttemptHistoryItemDto[];
  total: number;
  page: number;
  pageSize: number;
  overview: HistoryOverviewDto;
}

export interface RetryAttemptRequestDto {
  mode: 'retry_full' | 'retry_incorrect';
}
