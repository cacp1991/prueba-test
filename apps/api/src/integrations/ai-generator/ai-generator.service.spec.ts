import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RawPassageInput } from './ai-generator.port.js';
import { AiGeneratorService } from './ai-generator.service.js';
import {
  buildVerifiedSeedsFromSeries,
  type QuantitativeDatasetInput,
} from '../quantitative-engine/quantitative-math.engine.js';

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

  it('generates quantitative questions and verifies arithmetic against TypeScript seeds', async () => {
    const dataset: QuantitativeDatasetInput = {
      title: 'Cobertura de internet (prueba)',
      contextIntro: 'Porcentaje anual de usuarios.',
      labelColumn: 'Año',
      valueColumn: 'Cobertura',
      unit: '%',
      rows: [
        { label: '2021', value: 100 },
        { label: '2022', value: 120 },
        { label: '2023', value: 150 },
        { label: '2024', value: 200 },
      ],
      sourceCitation: 'Banco Mundial (prueba)',
      license: 'CC BY 4.0',
      sourceTag: 'worldbank',
      valueDecimals: 0,
    };

    const changeSeed = buildVerifiedSeedsFromSeries(dataset).find(
      (s) => s.seedId === 'seed-pct-change',
    )!;

    // LLM devuelve un número incorrecto (70 % en vez de 100 %): TS debe reemplazarlo por la semilla verificada.
    const hallucinatedPayload = {
      questions: [
        {
          seedId: 'seed-pct-change',
          competencyName: 'Formulación y ejecución',
          difficulty: 'medium',
          promptMarkdown: 'Pregunta de IA con cálculo alucinado entre 2021 y 2024.',
          options: [
            { label: 'A', contentMarkdown: '70,0 %', isCorrect: true, explanation: 'Error de IA.' },
            { label: 'B', contentMarkdown: '50,0 %', isCorrect: false, explanation: 'Distractor.' },
            { label: 'C', contentMarkdown: '120,0 %', isCorrect: false, explanation: 'Distractor.' },
            { label: 'D', contentMarkdown: '200,0 %', isCorrect: false, explanation: 'Distractor.' },
          ],
          generalExplanation: 'Explicación larga de prueba con un cálculo que no coincide.',
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(hallucinatedPayload) }] } }],
        }),
        { status: 200 },
      ),
    );

    const service = new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' }));
    const result = await service.generateQuantitativeQuestions(dataset, [changeSeed], 1);

    expect(result.provider).toBe('gemini');
    expect(result.aiAcceptedCount).toBe(0);
    expect(result.tsFallbackCount).toBe(1);
    expect(result.questions[0]?.options.find((o) => o.isCorrect)?.contentMarkdown).toBe(
      changeSeed.expectedAnswerDisplay,
    );
  });

  it('includes a truncated error body snippet when Gemini and Groq return HTTP errors', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'Model not found in v1beta' } }), {
          status: 404,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'model_not_found' } }), {
          status: 404,
        }),
      );

    const service = new AiGeneratorService(
      createConfig({ GEMINI_API_KEY: 'gem-key', GROQ_API_KEY: 'groq-key' }),
    );
    await expect(service.generateCriticalReadingQuestions(samplePassage, 1)).rejects.toThrow(
      /Model not found in v1beta.*model_not_found/,
    );
  });

  it('respects custom AI_PROVIDER_ORDER and falls back to OpenRouter', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('groq unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(validPayload) } }],
          }),
          { status: 200 },
        ),
      );

    const service = new AiGeneratorService(
      createConfig({
        AI_PROVIDER_ORDER: 'groq,openrouter,gemini',
        GEMINI_API_KEY: 'gem-key',
        GROQ_API_KEY: 'groq-key',
        OPENROUTER_API_KEY: 'or-key',
      }),
    );

    expect(service.isConfigured()).toBe(true);
    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = typeof fetchMock.mock.calls[0]?.[0] === 'string' ? fetchMock.mock.calls[0][0] : '';
    const secondUrl = typeof fetchMock.mock.calls[1]?.[0] === 'string' ? fetchMock.mock.calls[1][0] : '';
    expect(firstUrl).toContain('api.groq.com');
    expect(secondUrl).toContain('openrouter.ai');
    expect(result.provider).toBe('openrouter');
  });

  it('generates expert Spanish questions for diseno-de-software including previous-attempt exclusions in prompt', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  stimulus: {
                    title: 'Arquitectura de eventos en un bootcamp de software',
                    contentType: 'text',
                    bodyMarkdown:
                      'Un equipo de estudiantes de un bootcamp de ingeniería construye una plataforma de inscripciones y necesita desacoplar el envío de correos de la confirmación de pago.',
                  },
                  questions: [
                    {
                      competencyName: 'Modelado y arquitectura',
                      difficulty: 'medium',
                      promptMarkdown:
                        'Según el caso del bootcamp, ¿qué mecanismo evita que un fallo temporal en el servicio de correo bloquee la confirmación de pago?',
                      options: [
                        { label: 'A', contentMarkdown: 'Publicar un evento asíncrono en una cola de mensajes.', isCorrect: true, explanation: 'Correcta: desacopla los dos procesos.' },
                        { label: 'B', contentMarkdown: 'Ejecutar el envío dentro de la misma transacción bloqueante.', isCorrect: false, explanation: 'Acopla ambos servicios y eleva fallos.' },
                        { label: 'C', contentMarkdown: 'Eliminar la confirmación de pago en la base de datos.', isCorrect: false, explanation: 'Provoca pérdida de datos críticos.' },
                        { label: 'D', contentMarkdown: 'Reintentar indefinidamente en el hilo del navegador.', isCorrect: false, explanation: 'No garantiza consistencia en el servidor.' },
                      ],
                      generalExplanation: 'Una cola de mensajes desacopla la disponibilidad del correo respecto al pago.',
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const service = new AiGeneratorService(
      createConfig({ AI_PROVIDER_ORDER: 'groq', GROQ_API_KEY: 'groq-key' }),
    );
    const result = await service.generateExpertModuleQuestions('diseno-de-software', 1, {
      previousPrompts: ['Pregunta previa sobre normalización de tablas SQL'],
      previousStimulusTitles: ['Modelo relacional antiguo'],
    });

    const rawBody = fetchMock.mock.calls[0]?.[1]?.body;
    const requestBody = typeof rawBody === 'string' ? rawBody : '';
    expect(requestBody).toContain('Modelo relacional antiguo');
    expect(requestBody).toContain('Pregunta previa sobre normalización de tablas SQL');
    expect(result.questions).toHaveLength(1);
    expect(result.provider).toBe('groq');
  });

  it('falls back across comma-separated GEMINI_MODEL entries when earlier models fail', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('quota exceeded', { status: 429 }))
      .mockResolvedValueOnce(new Response('model overloaded', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(validPayload) }] } }],
          }),
          { status: 200 },
        ),
      );

    const service = new AiGeneratorService(
      createConfig({
        GEMINI_API_KEY: 'gem-key',
        GEMINI_MODEL: 'gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.8-flash',
      }),
    );

    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const urls = fetchMock.mock.calls.map((call) => (typeof call[0] === 'string' ? call[0] : ''));
    expect(urls[0]).toContain('gemini-3.5-flash-lite');
    expect(urls[1]).toContain('gemini-3.6-flash');
    expect(urls[2]).toContain('gemini-3.8-flash');
    expect(result.provider).toBe('gemini');
    expect(result.questions).toHaveLength(1);
  });

  it('falls back across comma-separated GROQ_MODEL entries when the first model fails', async () => {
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
      createConfig({
        AI_PROVIDER_ORDER: 'groq,openrouter,gemini',
        GROQ_API_KEY: 'groq-key',
        GROQ_MODEL: 'openai/gpt-oss-120b,qwen/qwen3.8-27b',
      }),
    );

    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as { model?: string };
    const secondBody = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string) as { model?: string };
    expect(firstBody.model).toBe('openai/gpt-oss-120b');
    expect(secondBody.model).toBe('qwen/qwen3.8-27b');
    expect(result.provider).toBe('groq');
    expect(result.questions).toHaveLength(1);
  });

  it('sends reasoning_effort low for Groq gpt-oss models and retries without response_format on json_validate_failed', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              message: 'Failed to validate JSON.',
              code: 'json_validate_failed',
            },
          }),
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(validPayload) } }],
          }),
          { status: 200 },
        ),
      );

    const service = new AiGeneratorService(
      createConfig({
        AI_PROVIDER_ORDER: 'groq',
        GROQ_API_KEY: 'groq-key',
        GROQ_MODEL: 'openai/gpt-oss-20b',
      }),
    );

    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as Record<string, unknown>;
    const secondBody = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string) as Record<string, unknown>;
    expect(firstBody['reasoning_effort']).toBe('low');
    expect(firstBody['max_completion_tokens']).toBe(4096);
    expect(firstBody['response_format']).toEqual({ type: 'json_object' });
    expect(secondBody['response_format']).toBeUndefined();
    expect(result.provider).toBe('groq');
    expect(result.questions).toHaveLength(1);
  });

  it('retries a single configured Gemini model once on transient HTTP 503', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('high demand', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(validPayload) }] } }],
          }),
          { status: 200 },
        ),
      );

    const service = new AiGeneratorService(
      createConfig({
        GEMINI_API_KEY: 'gem-key',
        GEMINI_MODEL: 'gemini-3.5-flash-lite',
      }),
    );

    const result = await service.generateCriticalReadingQuestions(samplePassage, 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.provider).toBe('gemini');
    expect(result.questions).toHaveLength(1);
  });
});
