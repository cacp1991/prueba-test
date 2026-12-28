import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { describe, expect, it } from 'vitest';
import {
  buildAvoidHistoryPromptSection,
  deduplicateHistoryContext,
  filterNovelQuestions,
  isLikelySpanishText,
  isPromptTemplateRepeated,
  isTitleRepeated,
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
    expect(en).toContain('swapping city');
  });

  it('detects cloned charts/indicators with swapped cities, countries, dates, or periods', () => {
    expect(
      isTitleRepeated('Velocidad máxima diaria del viento en Cartagena (12-23 a 12-27)', [
        'Velocidad máxima diaria del viento en Cali (12-20 a 12-24)',
      ]),
    ).toBe(true);

    expect(
      isTitleRepeated('PIB per cápita (USD corrientes) en México (2021–2025)', [
        'PIB per cápita (USD corrientes) en Perú (2020–2024)',
      ]),
    ).toBe(true);

    expect(
      isTitleRepeated('Evolución mensual de la TRM en Colombia (COP/USD)', [
        'Evolución trimestral de la TRM en Colombia (COP/USD)',
      ]),
    ).toBe(true);

    expect(
      isTitleRepeated('Análisis de latencia en microservicios universitarios', [
        'Velocidad máxima diaria del viento en Cali (12-23 a 12-27)',
      ]),
    ).toBe(false);
  });

  it('detects coin/dice and deterministic table prompt clones across different values', () => {
    expect(
      isPromptTemplateRepeated(
        'Al realizar 3 lanzamientos independientes de un dado equilibrado, se obtuvo el mismo resultado en todos ellos. ¿Cuál es la probabilidad de repetir ese resultado en el siguiente lanzamiento?',
        [
          'Al realizar 2 lanzamientos independientes de una moneda justa (cara), se obtuvo el mismo resultado en todos ellos. ¿Cuál es la probabilidad de repetir ese resultado en el siguiente lanzamiento?',
        ],
      ),
    ).toBe(true);

    expect(
      isPromptTemplateRepeated(
        'Para dimensionar capacidad en el siguiente periodo, ¿cuál es el promedio aritmético de Viento máximo en la tabla?',
        [
          'Para dimensionar capacidad en el siguiente periodo, ¿cuál es el promedio aritmético de Manufactura en la tabla?',
        ],
      ),
    ).toBe(true);

    expect(
      isPromptTemplateRepeated(
        'Un laboratorio evalúa la desviación estándar de tres sensores de humedad en invernaderos automatizados.',
        [
          'Para dimensionar capacidad en el siguiente periodo, ¿cuál es el promedio aritmético de Manufactura en la tabla?',
        ],
      ),
    ).toBe(false);
  });

  it('deduplicates repeated structural signatures in history context while keeping unique entries', () => {
    const deduped = deduplicateHistoryContext(
      [
        'Para dimensionar capacidad en el siguiente periodo, ¿cuál es el promedio aritmético de Viento máximo en la tabla?',
        'Para dimensionar capacidad en el siguiente periodo, ¿cuál es el promedio aritmético de Manufactura en la tabla?',
        '¿Qué estrategia reduce la latencia P95 en un clúster distribuido con caché Redis?',
      ],
      [
        'Velocidad máxima diaria del viento en Cali (12-23 a 12-27)',
        'Velocidad máxima diaria del viento en Cartagena (12-20 a 12-24)',
        'Consumo energético en un centro de datos regional',
      ],
    );

    expect(deduped.previousStimulusTitles).toHaveLength(2);
    expect(deduped.previousPrompts).toHaveLength(2);
    expect(deduped.previousStimulusTitles[0]).toContain('Cali');
    expect(deduped.previousStimulusTitles[1]).toContain('centro de datos');
  });
});
