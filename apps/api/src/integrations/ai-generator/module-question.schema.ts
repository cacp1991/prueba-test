import { createHash } from 'node:crypto';
import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { z } from 'zod';
import { sanitizeDisplayText } from '../quantitative-engine/quantitative-math.engine.js';
import type { ModuleExpertProfile } from './module-expert-profiles.js';
import {
  isLikelySpanishText,
  isTitleRepeated,
  isTooSimilarToHistory,
  type GenerationContext,
} from './question-similarity.util.js';

const optionLabels = ['A', 'B', 'C', 'D'] as const;

const optionSchema = z.object({
  label: z.enum(optionLabels),
  contentMarkdown: z.string().min(1).max(600),
  isCorrect: z.boolean(),
  explanation: z.string().min(8).max(600),
});

export const generatedExpertModuleBatchSchema = z.object({
  stimulus: z
    .object({
      title: z.string().min(4).max(200),
      contentType: z.enum(['text', 'table', 'prompt']).default('text'),
      bodyMarkdown: z.string().min(40).max(2_500),
      sourceCitation: z
        .string()
        .min(4)
        .max(300)
        .nullish()
        .transform((v) => v ?? undefined),
    })
    .nullish()
    .transform((v) => v ?? undefined),
  questions: z
    .array(
      z.object({
        competencyName: z.string().min(3).max(160),
        difficulty: z.enum(['low', 'medium', 'high']),
        promptMarkdown: z.string().min(15).max(1_000),
        options: z
          .array(optionSchema)
          .nullish()
          .transform((v) => v ?? []),
        generalExplanation: z.string().min(15).max(1_200),
        studyTip: z
          .string()
          .min(8)
          .max(500)
          .nullish()
          .transform((v) => v ?? undefined),
      }),
    )
    .min(1)
    .max(5),
});

export type ValidatedExpertModuleBatch = z.infer<typeof generatedExpertModuleBatchSchema>;

function resolveCompetency(requested: string, profile: ModuleExpertProfile): string {
  const normalized = requested.trim().toLowerCase();
  const exact = profile.competencies.find((c) => c.toLowerCase() === normalized);
  if (exact) return exact;
  const partial = profile.competencies.find(
    (c) => c.toLowerCase().includes(normalized) || normalized.includes(c.toLowerCase()),
  );
  return partial ?? profile.competencies[0]!;
}

/**
 * Valida, sanea (sin asteriscos ni etiquetas internas), exige español en módulos no-inglés
 * y filtra cualquier pregunta repetida o cercana al último intento del usuario.
 */
export function validateAndMapExpertModuleBatch(
  profile: ModuleExpertProfile,
  rawBatch: ValidatedExpertModuleBatch,
  context?: GenerationContext,
): { stimuli: ImportStimulusDto[]; questions: ImportQuestionDto[] } {
  const stimuli: ImportStimulusDto[] = [];
  let stimulusKey: string | undefined;
  let stimulusTitle: string | undefined;

  if (rawBatch.stimulus) {
    const cleanTitle = sanitizeDisplayText(rawBatch.stimulus.title);
    const cleanBody = sanitizeDisplayText(rawBatch.stimulus.bodyMarkdown);

    // Exige español cuando el módulo no es Inglés.
    if (profile.language === 'es' && !isLikelySpanishText(`${cleanTitle} ${cleanBody}`)) {
      return { stimuli: [], questions: [] };
    }

    if (isTitleRepeated(cleanTitle, context?.previousStimulusTitles ?? [])) {
      return { stimuli: [], questions: [] };
    }

    stimulusTitle = cleanTitle;
    stimulusKey = `exp-stim-${profile.slug}-${createHash('sha256')
      .update(`${profile.slug}|${cleanTitle}|${cleanBody.slice(0, 120)}`)
      .digest('hex')
      .slice(0, 16)}`;

    stimuli.push({
      clientKey: stimulusKey,
      title: cleanTitle,
      contentType: rawBatch.stimulus.contentType,
      bodyMarkdown: cleanBody,
      sourceCitation:
        rawBatch.stimulus.sourceCitation ??
        `Caso original contextualizado (${profile.recentYearRange}) — Saber Pro Simulator.`,
      license: 'CC BY 4.0',
    });
  }

  const questions: ImportQuestionDto[] = [];

  for (const q of rawBatch.questions) {
    const cleanPrompt = sanitizeDisplayText(q.promptMarkdown);
    const cleanExplanation = sanitizeDisplayText(q.generalExplanation);
    const cleanTip = q.studyTip ? sanitizeDisplayText(q.studyTip) : undefined;

    if (profile.language === 'es' && !isLikelySpanishText(cleanPrompt)) {
      continue;
    }

    if (isTooSimilarToHistory(cleanPrompt, stimulusTitle, context)) {
      continue;
    }

    if (profile.questionType === 'essay') {
      const hash = createHash('sha256')
        .update(`${profile.slug}|essay|${cleanPrompt.toLowerCase()}`)
        .digest('hex')
        .slice(0, 24);
      questions.push({
        competencyName: resolveCompetency(q.competencyName, profile),
        stimulusKey,
        questionType: 'essay',
        difficulty: q.difficulty,
        promptMarkdown: cleanPrompt,
        generalExplanation: cleanExplanation,
        studyTip: cleanTip,
        origin: 'public_api',
        fingerprint: `exp-${profile.slug}-${hash}`,
        options: [],
      });
      continue;
    }

    // Preguntas de selección múltiple: 4 opciones A–D con exactamente 1 correcta.
    if (q.options.length !== 4) continue;
    const correctCount = q.options.filter((o) => o.isCorrect).length;
    const uniqueLabels = new Set(q.options.map((o) => o.label));
    if (correctCount !== 1 || uniqueLabels.size !== 4) continue;

    const hash = createHash('sha256')
      .update(`${profile.slug}|${cleanPrompt.toLowerCase()}`)
      .digest('hex')
      .slice(0, 24);

    questions.push({
      competencyName: resolveCompetency(q.competencyName, profile),
      stimulusKey,
      questionType: 'single_choice',
      difficulty: q.difficulty,
      promptMarkdown: cleanPrompt,
      generalExplanation: cleanExplanation,
      studyTip: cleanTip,
      origin: 'public_api',
      fingerprint: `exp-${profile.slug}-${hash}`,
      options: [...q.options]
        .sort((a, b) => optionLabels.indexOf(a.label) - optionLabels.indexOf(b.label))
        .map((opt) => ({
          label: opt.label,
          contentMarkdown: sanitizeDisplayText(opt.contentMarkdown),
          isCorrect: opt.isCorrect,
          explanation: sanitizeDisplayText(opt.explanation),
        })),
    });
  }

  // Evita persistir estímulos huérfanos si todas sus preguntas fueron descartadas.
  if (questions.length === 0) {
    return { stimuli: [], questions: [] };
  }

  return { stimuli, questions };
}
