import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RawPassageInput } from './ai-generator.port.js';
import { AiGeneratorService } from './ai-generator.service.js';

const samplePassage: RawPassageInput = {
  title: 'Sobre la lectura crítica',
  bodyText:
    'Leer críticamente implica ir más allá de la decodificación literal para identificar supuestos, relaciones entre párrafos y la validez de las razones que sostienen una tesis.',
  sourceCitation: 'Autor Ejemplo (2025). Sobre la lectura crítica. OpenAlex.',
  sourceUrl: 'https://example.org/lectura',
  license: 'Open Access',
  sourceTag: 'openalex',
};

const validPayload = {
  questions: [
    {
      competencyName: 'Comprensión local',
      difficulty: 'low',
      promptMarkdown: '¿Qué significa la expresión "ir más allá de la decodificación literal" en el texto?',
      options: [
        { label: 'A', contentMarkdown: 'Leer en voz alta.', isCorrect: false, explanation: 'No se refiere a la lectura oral.' },
        { label: 'B', contentMarkdown: 'Analizar significados profundos y supuestos.', isCorrect: true, explanation: 'Correcta: coincide con las acciones enumeradas.' },
        { label: 'C', contentMarkdown: 'Memorizar fechas exactas.', isCorrect: false, explanation: 'No menciona fechas ni memorización.' },
        { label: 'D', contentMarkdown: 'Traducir el texto a otro idioma.', isCorrect: false, explanation: 'No habla de traducción.' },
      ],
      generalExplanation: 'El texto explica que leer críticamente incluye identificar supuestos y evaluar la validez de las razones.',
      studyTip: 'Observa las acciones que siguen a los dos puntos o a "para".',
    },
  ],
};

function createConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('AiGeneratorService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports configured when either GEMINI_API_KEY or GROQ_API_KEY is set', () => {
    expect(new AiGeneratorService(createConfig({})).isConfigured()).toBe(false);
    expect(new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' })).isConfigured()).toBe(true);
    expect(new AiGeneratorService(createConfig({ GROQ_API_KEY: 'groq-key' })).isConfigured()).toBe(true);
  });

  it('generates and validates questions using Gemini as primary provider', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(validPayload) }] } }],
        }),
        { status: 200 },
      ),
    );

    const service = new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' }));
    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.provider).toBe('gemini');
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.options.filter((o) => o.isCorrect)).toHaveLength(1);
    expect(result.stimulus.title).toBe(samplePassage.title);
  });

  it('falls back to Groq when Gemini returns HTTP 429', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(validPayload) } }],
          }),
          { status: 200 },
        ),
      );

    const service = new AiGeneratorService(
      createConfig({ GEMINI_API_KEY: 'gem-key', GROQ_API_KEY: 'groq-key' }),
    );
    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.provider).toBe('groq');
    expect(result.questions).toHaveLength(1);
  });

  it('rejects malformed AI JSON with more than one correct answer', async () => {
    const invalidPayload = {
      questions: [
        {
          ...validPayload.questions[0]!,
          options: validPayload.questions[0]!.options.map((opt) => ({
            ...opt,
            isCorrect: opt.label === 'A' || opt.label === 'B',
          })),
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(invalidPayload) }] } }],
        }),
        { status: 200 },
      ),
    );

    const service = new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' }));
    await expect(service.generateCriticalReadingQuestions(samplePassage, 1)).rejects.toThrow(
      /No AI provider succeeded/,
    );
  });
});
