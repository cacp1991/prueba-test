import { createHash } from 'node:crypto';
import type { EssayEvaluationDto, ImportQuestionDto, ImportStimulusDto, QuestionType } from '@app/shared';
import { z } from 'zod';
import {
  buildProjectFingerprint,
  mapProjectSeedToImportQuestion,
  type VerifiedProjectMathSeed,
} from '../project-engine/project-math.engine.js';
import { numbersMatch, parseNumericToken } from '../quantitative-engine/quantitative-math.engine.js';

export const CIUDADANAS_COMPETENCIES = [
  'Conocimientos constitucionales',
  'Pensamiento sistémico',
  'Multiperspectivismo y argumentación',
] as const;

export const PROYECTUAL_COMPETENCIES = [
  'Comprensión proyectual y urbana',
  'Argumentación espacial y normativa',
] as const;

export const FPI_COMPETENCIES = [
  'Responsabilidad disciplinar y ética',
  'Entorno y caracterización del proyecto',
  'Formulación y evaluación metodológica',
] as const;

export const INGLES_COMPETENCIES = [
  'Vocabulario y definiciones',
  'Interacción comunicativa',
  'Gramática y lectura en contexto',
] as const;

export const SOFTWARE_COMPETENCIES = [
  'Especificación y requisitos',
  'Modelado y arquitectura',
] as const;

export const PROJECT_FINANCE_COMPETENCIES = [
  'Formulación de proyectos',
  'Evaluación financiera',
  'Gestión y proyección',
] as const;

const MERMAID_HEADER_PATTERN =
  /^\s*(classDiagram|sequenceDiagram|erDiagram|flowchart\s+(LR|RL|TD|TB|BT)|graph\s+(LR|RL|TD|TB|BT)|stateDiagram(-v2)?)\b/m;

/** Crea un esquema Zod reutilizable para preguntas de opción única con N opciones (3, 4 u 8). */
export function createChoiceBatchSchema(
  competencies: readonly [string, ...string[]],
  allowedLabels: readonly [string, ...string[]],
  exactOptionCount: number,
) {
  const questionSchema = z
    .object({
      competencyName: z.enum(competencies),
      difficulty: z.enum(['low', 'medium', 'high']),
      promptMarkdown: z.string().min(10).max(900),
      options: z
        .array(
          z.object({
            label: z.enum(allowedLabels),
            contentMarkdown: z.string().min(1).max(600),
            isCorrect: z.boolean(),
            explanation: z.string().min(5).max(600),
          }),
        )
        .length(exactOptionCount),
      generalExplanation: z.string().min(15).max(1100),
      studyTip: z.string().min(5).max(500).optional(),
    })
    .refine(
      (q) => q.options.filter((opt) => opt.isCorrect).length === 1,
      'Each question must have exactly one correct option.',
    )
    .refine(
      (q) => new Set(q.options.map((opt) => opt.label)).size === exactOptionCount,
      `Options must contain ${exactOptionCount} unique labels.`,
    );

  return z.object({
    questions: z.array(questionSchema).min(1).max(5),
  });
}

export const generatedSoftwareDesignBatchSchema = z.object({
  diagramTitle: z.string().min(5).max(160),
  contextSummary: z.string().min(20).max(900),
  mermaidDiagram: z
    .string()
    .min(20)
    .max(2500)
    .refine(
      (code) => MERMAID_HEADER_PATTERN.test(code),
      'mermaidDiagram must start with a supported Mermaid diagram header.',
    ),
  questions: createChoiceBatchSchema(SOFTWARE_COMPETENCIES, ['A', 'B', 'C', 'D'], 4).shape.questions,
});

export const generatedSeededProjectQuestionSchema = z
  .object({
    seedId: z.string().min(1).max(64),
    competencyName: z.string().min(3).max(120),
    difficulty: z.enum(['low', 'medium', 'high']),
    promptMarkdown: z.string().min(15).max(900),
    options: z
      .array(
        z.object({
          label: z.enum(['A', 'B', 'C', 'D']),
          contentMarkdown: z.string().min(1).max(600),
          isCorrect: z.boolean(),
          explanation: z.string().min(8).max(600),
        }),
      )
      .length(4),
    generalExplanation: z.string().min(20).max(1200),
    studyTip: z.string().min(8).max(500).optional(),
  })
  .refine(
    (q) => q.options.filter((opt) => opt.isCorrect).length === 1,
    'Each seeded project question must have exactly one correct option.',
  )
  .refine(
    (q) => new Set(q.options.map((opt) => opt.label)).size === 4,
    'Options must contain unique labels A, B, C, and D.',
  );

export const generatedSeededProjectBatchSchema = z.object({
  questions: z.array(generatedSeededProjectQuestionSchema).min(1).max(5),
});

export const generatedEssayPromptSchema = z.object({
  title: z.string().min(8).max(180),
  contextMarkdown: z.string().min(40).max(1400),
  promptMarkdown: z.string().min(20).max(700),
  studyTip: z.string().min(10).max(500).optional(),
  rubricCriteria: z.array(z.string().min(8).max(240)).min(3).max(5),
});

export const generatedEssayEvaluationSchema = z.object({
  overallScore: z.number().min(0).max(100),
  dimensions: z
    .array(
      z.object({
        dimension: z.enum(['forma_expresion', 'planteamiento_definido', 'organizacion_texto']),
        label: z.string().min(3).max(80),
        score: z.number().min(0).max(100),
        feedback: z.string().min(10).max(500),
      }),
    )
    .length(3),
  recommendations: z.array(z.string().min(8).max(300)).min(1).max(4),
});

export function mapChoiceQuestionsToImport(input: {
  moduleSlug: string;
  sourceTag: string;
  stimulusKey: string;
  stimulusTitle: string;
  questionType: QuestionType;
  allowedLabels: readonly string[];
  questions: Array<{
    competencyName: string;
    difficulty: 'low' | 'medium' | 'high';
    promptMarkdown: string;
    generalExplanation: string;
    studyTip?: string;
    options: Array<{
      label: string;
      contentMarkdown: string;
      isCorrect: boolean;
      explanation: string;
    }>;
  }>;
}): ImportQuestionDto[] {
  return input.questions.map((q) => {
    const hash = createHash('sha256')
      .update(`${input.moduleSlug}|${input.sourceTag}|${input.stimulusTitle}|${q.promptMarkdown.trim().toLowerCase()}`)
      .digest('hex')
      .slice(0, 22);
    return {
      competencyName: q.competencyName,
      stimulusKey: input.stimulusKey,
      questionType: input.questionType,
      difficulty: q.difficulty,
      promptMarkdown: q.promptMarkdown.trim(),
      generalExplanation: q.generalExplanation.trim(),
      studyTip: q.studyTip?.trim(),
      origin: input.sourceTag === 'parametric' ? 'parametric' : 'public_api',
      fingerprint: `${input.sourceTag}-${hash}`,
      options: [...q.options]
        .sort((a, b) => input.allowedLabels.indexOf(a.label) - input.allowedLabels.indexOf(b.label))
        .map((opt) => ({
          label: opt.label,
          contentMarkdown: opt.contentMarkdown.trim(),
          isCorrect: opt.isCorrect,
          explanation: opt.explanation.trim(),
        })),
    };
  });
}

function passesSeededArithmeticGate(
  aiQuestion: z.infer<typeof generatedSeededProjectQuestionSchema>,
  seed: VerifiedProjectMathSeed,
): boolean {
  const normalizedTexts = aiQuestion.options.map((o) => o.contentMarkdown.trim().toLowerCase());
  if (new Set(normalizedTexts).size !== 4) {
    return false;
  }

  if (seed.expectedNumericValue === null) {
    return true;
  }

  const correctOption = aiQuestion.options.find((o) => o.isCorrect);
  if (!correctOption) {
    return false;
  }

  const correctValue = parseNumericToken(correctOption.contentMarkdown);
  if (
    correctValue === null ||
    !numbersMatch(correctValue, seed.expectedNumericValue, seed.tolerance)
  ) {
    return false;
  }

  for (const option of aiQuestion.options) {
    if (option.isCorrect) continue;
    const distractorValue = parseNumericToken(option.contentMarkdown);
    if (
      distractorValue !== null &&
      numbersMatch(distractorValue, seed.expectedNumericValue, seed.tolerance)
    ) {
      return false;
    }
  }

  return true;
}

/** Verifica aritméticamente los ítems de proyectos redactados por IA contra las semillas de TypeScript. */
export function verifyAndMapSeededProjectBatch(
  stimulus: ImportStimulusDto,
  seeds: VerifiedProjectMathSeed[],
  aiBatch: z.infer<typeof generatedSeededProjectBatchSchema>,
  sourceTag: string,
): {
  stimulus: ImportStimulusDto;
  questions: ImportQuestionDto[];
  aiAcceptedCount: number;
  tsFallbackCount: number;
} {
  const stimulusKey = stimulus.clientKey!;
  const aiBySeed = new Map(aiBatch.questions.map((q) => [q.seedId, q]));
  const labels = ['A', 'B', 'C', 'D'] as const;

  const questions: ImportQuestionDto[] = [];
  let aiAcceptedCount = 0;
  let tsFallbackCount = 0;

  for (const seed of seeds) {
    const aiQuestion = aiBySeed.get(seed.seedId);
    if (aiQuestion && passesSeededArithmeticGate(aiQuestion, seed)) {
      const nonce = sourceTag === 'parametric' ? seed.fingerprintSeed : undefined;
      questions.push({
        competencyName: seed.competencyName,
        stimulusKey,
        questionType: 'single_choice',
        difficulty: aiQuestion.difficulty,
        promptMarkdown: aiQuestion.promptMarkdown.trim(),
        generalExplanation: aiQuestion.generalExplanation.trim(),
        studyTip: aiQuestion.studyTip?.trim() ?? seed.studyTip,
        origin: sourceTag === 'parametric' ? 'parametric' : 'public_api',
        fingerprint: buildProjectFingerprint(
          sourceTag,
          stimulus.title,
          aiQuestion.promptMarkdown,
          nonce,
        ),
        options: [...aiQuestion.options]
          .sort((a, b) => labels.indexOf(a.label) - labels.indexOf(b.label))
          .map((opt) => ({
            label: opt.label,
            contentMarkdown: opt.contentMarkdown.trim(),
            isCorrect: opt.isCorrect,
            explanation: opt.explanation.trim(),
          })),
      });
      aiAcceptedCount += 1;
    } else {
      questions.push(mapProjectSeedToImportQuestion(stimulusKey, stimulus.title, sourceTag, seed));
      tsFallbackCount += 1;
    }
  }

  return { stimulus, questions, aiAcceptedCount, tsFallbackCount };
}

export function normalizeEssayEvaluation(
  raw: z.infer<typeof generatedEssayEvaluationSchema>,
  wordCount: number,
  paragraphCount: number,
): EssayEvaluationDto {
  const dimensions = raw.dimensions.map((d) => ({
    dimension: d.dimension,
    label: d.label.trim(),
    score: Math.round(d.score),
    feedback: d.feedback.trim(),
  }));
  const weighted = Math.round(
    (dimensions.find((d) => d.dimension === 'forma_expresion')?.score ?? 0) * 0.3 +
      (dimensions.find((d) => d.dimension === 'planteamiento_definido')?.score ?? 0) * 0.4 +
      (dimensions.find((d) => d.dimension === 'organizacion_texto')?.score ?? 0) * 0.3,
  );

  return {
    overallScore: weighted,
    wordCount,
    paragraphCount,
    dimensions,
    recommendations: raw.recommendations.map((r) => r.trim()),
  };
}
