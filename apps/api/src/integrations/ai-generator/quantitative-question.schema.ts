import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { z } from 'zod';
import {
  buildQuantitativeFingerprint,
  buildStimulusFromDataset,
  mapSeedToImportQuestion,
  numbersMatch,
  parseNumericToken,
  RAZONAMIENTO_CUANTITATIVO_COMPETENCIES,
  type QuantitativeDatasetInput,
  type VerifiedQuantitativeSeed,
} from '../quantitative-engine/quantitative-math.engine.js';

const optionLabels = ['A', 'B', 'C', 'D'] as const;

/**
 * Esquema Zod para validar cada pregunta de Razonamiento Cuantitativo redactada por IA.
 * El campo `seedId` permite cruzar cada respuesta contra su cálculo verificado en TypeScript.
 */
export const generatedQuantitativeQuestionSchema = z
  .object({
    seedId: z.string().min(1).max(64),
    competencyName: z.enum(RAZONAMIENTO_CUANTITATIVO_COMPETENCIES),
    difficulty: z.enum(['low', 'medium', 'high']),
    promptMarkdown: z.string().min(15).max(900),
    options: z
      .array(
        z.object({
          label: z.enum(optionLabels),
          contentMarkdown: z.string().min(1).max(600),
          isCorrect: z.boolean(),
          explanation: z.string().min(10).max(600),
        }),
      )
      .length(4),
    generalExplanation: z.string().min(20).max(1200),
    studyTip: z.string().min(10).max(500).optional(),
  })
  .refine(
    (q) => q.options.filter((opt) => opt.isCorrect).length === 1,
    'Each quantitative question must have exactly one correct option.',
  )
  .refine(
    (q) => new Set(q.options.map((opt) => opt.label)).size === 4,
    'Options must contain unique labels A, B, C, and D.',
  );

export const generatedQuantitativeBatchSchema = z.object({
  questions: z.array(generatedQuantitativeQuestionSchema).min(1).max(5),
});

export type ValidatedQuantitativeBatch = z.infer<typeof generatedQuantitativeBatchSchema>;
export type ValidatedQuantitativeQuestion = z.infer<typeof generatedQuantitativeQuestionSchema>;

export interface VerifiedQuantitativeBatchResult {
  stimulus: ImportStimulusDto;
  questions: ImportQuestionDto[];
  /** Cantidad de ítems redactados por la IA que aprobaron la verificación aritmética en TS. */
  aiAcceptedCount: number;
  /** Cantidad de ítems en los que se usó el respaldo determinista calculado en TypeScript. */
  tsFallbackCount: number;
}

/**
 * Compuerta estricta de verificación aritmética en TypeScript.
 * Comprueba que:
 * 1. Las 4 opciones tengan textos distintos.
 * 2. Si la semilla espera un valor numérico, la opción correcta de la IA coincida dentro de
 *    la tolerancia y ningún distractor coincida accidentalmente con ese mismo valor.
 */
function passesArithmeticGate(
  aiQuestion: ValidatedQuantitativeQuestion,
  seed: VerifiedQuantitativeSeed,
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
  if (correctValue === null || !numbersMatch(correctValue, seed.expectedNumericValue, seed.tolerance)) {
    return false;
  }

  // Ningún distractor puede contener el mismo valor numérico correcto dentro de la tolerancia.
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

/**
 * Combina la salida estructurada de la IA con las semillas verificadas en TypeScript.
 * Cualquier ítem omitido o con aritmética incorrecta se sustituye de forma transparente
 * por su versión determinista en TypeScript, garantizando exactitud matemática al 100 %.
 */
export function verifyAndMapQuantitativeBatch(
  dataset: QuantitativeDatasetInput,
  verifiedSeeds: VerifiedQuantitativeSeed[],
  aiBatch: ValidatedQuantitativeBatch,
): VerifiedQuantitativeBatchResult {
  const stimulus = buildStimulusFromDataset(dataset);
  const stimulusKey = stimulus.clientKey!;
  const aiBySeed = new Map(aiBatch.questions.map((q) => [q.seedId, q]));

  const questions: ImportQuestionDto[] = [];
  let aiAcceptedCount = 0;
  let tsFallbackCount = 0;

  for (const seed of verifiedSeeds) {
    const aiQuestion = aiBySeed.get(seed.seedId);

    if (aiQuestion && passesArithmeticGate(aiQuestion, seed)) {
      const nonce = dataset.sourceTag === 'parametric' ? seed.fingerprintSeed : undefined;
      questions.push({
        // Se preserva la competencia oficial de la semilla para respetar la cobertura DCE.
        competencyName: seed.competencyName,
        stimulusKey,
        questionType: 'single_choice',
        difficulty: aiQuestion.difficulty,
        promptMarkdown: aiQuestion.promptMarkdown.trim(),
        generalExplanation: aiQuestion.generalExplanation.trim(),
        studyTip: aiQuestion.studyTip?.trim() ?? seed.studyTip,
        origin: dataset.sourceTag === 'parametric' ? 'parametric' : 'public_api',
        fingerprint: buildQuantitativeFingerprint(
          dataset.sourceTag,
          dataset.title,
          aiQuestion.promptMarkdown,
          nonce,
        ),
        options: [...aiQuestion.options]
          .sort((a, b) => optionLabels.indexOf(a.label) - optionLabels.indexOf(b.label))
          .map((opt) => ({
            label: opt.label,
            contentMarkdown: opt.contentMarkdown.trim(),
            isCorrect: opt.isCorrect,
            explanation: opt.explanation.trim(),
          })),
      });
      aiAcceptedCount += 1;
    } else {
      questions.push(mapSeedToImportQuestion(dataset, stimulusKey, seed));
      tsFallbackCount += 1;
    }
  }

  return {
    stimulus,
    questions,
    aiAcceptedCount,
    tsFallbackCount,
  };
}
