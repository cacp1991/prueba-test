import { describe, expect, it } from 'vitest';
import type { AttemptReviewDto } from '@app/shared';
import { PdfKitReportGenerator } from './pdfkit-report.generator.js';

describe('PdfKitReportGenerator', () => {
  it('generates a valid PDF buffer starting with %PDF-', async () => {
    const generator = new PdfKitReportGenerator();
    const review: AttemptReviewDto = {
      id: '11111111-1111-1111-1111-111111111111',
      moduleId: '22222222-2222-2222-2222-222222222222',
      moduleSlug: 'lectura-critica',
      moduleName: 'Lectura Crítica',
      supportsEssay: false,
      parentAttemptId: null,
      mode: 'random',
      status: 'completed',
      totalQuestions: 1,
      correctCount: 1,
      scorePercentage: 100,
      durationSeconds: 95,
      timeLimitSeconds: 1500,
      startedAt: '2026-12-21T00:00:00.000Z',
      completedAt: '2026-12-21T00:01:35.000Z',
      competencyBreakdown: [
        { competencyName: 'Comprensión local', total: 1, correct: 1, percentage: 100 },
      ],
      comparison: null,
      questions: [
        {
          itemId: 'item-1',
          questionId: 'q-1',
          itemOrder: 1,
          questionType: 'single_choice',
          difficulty: 'low',
          competencyName: 'Comprensión local',
          affirmation: 'Identifica conectores.',
          promptMarkdown: '¿Qué función cumple "sin embargo"?',
          generalExplanation: 'Introduce un contraste.',
          studyTip: 'Revisa los conectores adversativos.',
          stimulus: null,
          options: [
            {
              id: 'opt-1',
              label: 'A',
              contentMarkdown: 'Contrastar ideas.',
              isCorrect: true,
              explanation: 'Correcta.',
            },
          ],
          selectedOptionId: 'opt-1',
          correctOptionId: 'opt-1',
          essayResponse: null,
          essayEvaluation: null,
          isCorrect: true,
          timeSpentSeconds: 20,
        },
      ],
      studyResources: [
        {
          id: 'res-1',
          moduleId: '22222222-2222-2222-2222-222222222222',
          competencyId: null,
          title: 'Guía abierta',
          resourceType: 'reading',
          url: 'https://es.wikiversity.org/',
          authorOrSource: 'Wikiversidad',
          license: 'CC BY-SA 4.0',
          summary: 'Resumen de estudio.',
          isOfficial: false,
        },
      ],
    };

    const buffer = await generator.generateAttemptReport(review, 'Ana Pérez');

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(500);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
