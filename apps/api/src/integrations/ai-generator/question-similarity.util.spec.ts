import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { describe, expect, it } from 'vitest';
import {
  buildAvoidHistoryPromptSection,
  filterNovelQuestions,
  isLikelySpanishText,
  isTooSimilarToHistory,
} from './question-similarity.util.js';

function makeQuestion(promptMarkdown: string, stimulusKey?: string): ImportQuestionDto {
  return {
    competencyName: 'Articulación global',
    stimulusKey,
    questionType: 'single_choice',
    difficulty: 'medium',
    promptMarkdown,
    generalExplanation: 'Explicación de prueba.',
    origin: 'public_api',
    fingerprint: `fp-${promptMarkdown.length}`,
    options: [],
  };
}

describe('question-similarity.util', () => {
  it('detects repeated prompts, paraphrased overlap, and repeated stimulus titles', () => {
    const context = {
      previousPrompts: [
        'Según el caso de la universidad, ¿qué patrón de arquitectura desacopla los controladores REST de los repositorios SQL?',
      ],
      previousStimulusTitles: ['Migración de monolito a Arquitectura Limpia en un bootcamp'],
    };

    expect(
      isTooSimilarToHistory(
        'En el caso de la universidad, ¿qué patrón de arquitectura desacopla los controladores REST y repositorios SQL?',
        undefined,
        context,
      ),
    ).toBe(true);

    expect(
      isTooSimilarToHistory(
        '¿Qué estrategia de índices reduce la latencia de lectura?',
        'Migración de monolito a Arquitectura Limpia en un bootcamp',
        context,
      ),
    ).toBe(true);

    expect(
      isTooSimilarToHistory(
        '¿Cómo influye la radiación solar diaria en el dimensionamiento de paneles fotovoltaicos?',
        'Energía renovable en laboratorios universitarios',
        context,
      ),
    ).toBe(false);
  });

  it('filters out similar questions and prunes orphan stimuli', () => {
    const stimuli: ImportStimulusDto[] = [
      { clientKey: 's1', title: 'Ética de la IA en campus universitarios', contentType: 'text', bodyMarkdown: 'Texto 1.' },
      { clientKey: 's2', title: 'Gestión hídrica en plantas industriales', contentType: 'text', bodyMarkdown: 'Texto 2.' },
    ];
    const questions = [
      makeQuestion('¿Cuál es la tesis sobre ética de la IA en campus?', 's1'),
      makeQuestion('¿Cuál estrategia optimiza el caudal tratado en la planta industrial?', 's2'),
    ];

    const filtered = filterNovelQuestions(questions, stimuli, {
      previousPrompts: [],
      previousStimulusTitles: ['Ética de la IA en campus universitarios'],
    });

    expect(filtered.stimuli).toHaveLength(1);
    expect(filtered.stimuli[0]?.clientKey).toBe('s2');
    expect(filtered.questions).toHaveLength(1);
  });

  it('distinguishes Spanish text from English text', () => {
    expect(
      isLikelySpanishText(
        'Según el texto, la universidad debe fortalecer la alfabetización digital mediante proyectos prácticos en los bootcamps.',
      ),
    ).toBe(true);

    expect(
      isLikelySpanishText(
        'According to the study, students who participate in the software engineering bootcamp improve their critical thinking skills.',
      ),
    ).toBe(false);
  });

  it('formats anti-repetition instructions in Spanish and English', () => {
    const es = buildAvoidHistoryPromptSection(
      { previousPrompts: ['Pregunta anterior de prueba'], previousStimulusTitles: ['Título previo'] },
      'es',
    );
    expect(es).toContain('NO repitas');
    expect(es).toContain('Título previo');

    const en = buildAvoidHistoryPromptSection(
      { previousPrompts: ['Previous test prompt'], previousStimulusTitles: ['Previous reading'] },
      'en',
    );
    expect(en).toContain('Do NOT repeat');
    expect(en).toContain('Previous reading');
  });
});
