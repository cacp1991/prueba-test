import { createHash } from 'node:crypto';
import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { z } from 'zod';
import type { RawPassageInput } from './ai-generator.port.js';

export const LECTURA_CRITICA_COMPETENCIES = [
  'Comprensión local',
  'Articulación global',
  'Reflexión y evaluación',
] as const;

const optionLabels = ['A', 'B', 'C', 'D'] as const;

export const generatedReadingQuestionSchema = z
  .object({
    competencyName: z.enum(LECTURA_CRITICA_COMPETENCIES),
    difficulty: z.enum(['low', 'medium', 'high']),
    promptMarkdown: z.string().min(15).max(800),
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
    generalExplanation: z.string().min(20).max(1000),
    studyTip: z.string().min(10).max(500).optional(),
  })
  .refine(
    (q) => q.options.filter((opt) => opt.isCorrect).length === 1,
    'Each question must have exactly one correct option.',
  )
  .refine(
    (q) => new Set(q.options.map((opt) => opt.label)).size === 4,
    'Options must contain unique labels A, B, C, and D.',
  );

export const generatedReadingBatchSchema = z.object({
  questions: z.array(generatedReadingQuestionSchema).min(1).max(5),
});

export type ValidatedReadingBatch = z.infer<typeof generatedReadingBatchSchema>;

function buildFingerprint(passage: RawPassageInput, promptMarkdown: string): string {
  const hash = createHash('sha256')
    .update(`${passage.sourceTag}|${passage.title}|${promptMarkdown.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 24);
  return `lc-${passage.sourceTag}-${hash}`;
}

export function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function mapToImportPayload(
  passage: RawPassageInput,
  batch: ValidatedReadingBatch,
): { stimulus: ImportStimulusDto; questions: ImportQuestionDto[] } {
  const stimulusKey = `lc-stim-${createHash('sha256')
    .update(`${passage.sourceTag}|${passage.title}|${passage.bodyText.slice(0, 120)}`)
    .digest('hex')
    .slice(0, 16)}`;

  const stimulus: ImportStimulusDto = {
    clientKey: stimulusKey,
    title: passage.title,
    contentType: 'text',
    bodyMarkdown: passage.bodyText,
    sourceCitation: passage.sourceCitation,
    sourceUrl: passage.sourceUrl,
    license: passage.license,
  };

  const questions: ImportQuestionDto[] = batch.questions.map((q) => ({
    competencyName: q.competencyName,
    stimulusKey,
    questionType: 'single_choice',
    difficulty: q.difficulty,
    promptMarkdown: q.promptMarkdown.trim(),
    generalExplanation: q.generalExplanation.trim(),
    studyTip: q.studyTip?.trim(),
    origin: 'public_api',
    fingerprint: buildFingerprint(passage, q.promptMarkdown),
    options: [...q.options]
      .sort((a, b) => optionLabels.indexOf(a.label) - optionLabels.indexOf(b.label))
      .map((opt) => ({
        label: opt.label,
        contentMarkdown: opt.contentMarkdown.trim(),
        isCorrect: opt.isCorrect,
        explanation: opt.explanation.trim(),
      })),
  }));

  return { stimulus, questions };
}
