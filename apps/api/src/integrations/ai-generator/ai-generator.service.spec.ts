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

  it('generates English Part 4 cloze items with 3 options (A-C)', async () => {
    const clozePayload = {
      questions: [
        {
          competencyName: 'Gramática y lectura en contexto',
          difficulty: 'low',
          promptMarkdown: 'She ____ to the library every morning.',
          options: [
            { label: 'A', contentMarkdown: 'go', isCorrect: false, explanation: 'Wrong agreement.' },
            { label: 'B', contentMarkdown: 'goes', isCorrect: true, explanation: 'Third person singular.' },
            { label: 'C', contentMarkdown: 'going', isCorrect: false, explanation: 'Needs auxiliary.' },
          ],
          generalExplanation: 'Simple present third-person singular takes -es after go.',
          studyTip: 'Check subject-verb agreement.',
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(clozePayload) }] } }],
        }),
        { status: 200 },
      ),
    );

    const service = new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' }));
    const result = await service.generateDomainQuestions({
      moduleSlug: 'ingles',
      sourceTag: 'wikipedia_en',
      title: 'Library',
      bodyMarkdown: 'A library is a collection of books and resources open to the public.',
      sourceCitation: 'Wikipedia (EN)',
      license: 'CC BY-SA 4.0',
      questionCount: 1,
      questionType: 'cloze',
      optionCount: 3,
      partLabel: 'Part 4 — Cloze (A-C)',
    });

    expect(result.questions[0]?.questionType).toBe('cloze');
    expect(result.questions[0]?.options.map((o) => o.label)).toEqual(['A', 'B', 'C']);
  });

  it('generates Software Design Mermaid diagram and validated questions', async () => {
    const dsPayload = {
      diagramTitle: 'Arquitectura Observer',
      contextSummary: 'Un publicador notifica cambios a múltiples suscriptores.',
      mermaidDiagram: 'classDiagram\n  class Subject {\n    +notify()\n  }\n  Subject --> Observer',
      questions: [
        {
          competencyName: 'Modelado y arquitectura',
          difficulty: 'medium',
          promptMarkdown: '¿Qué ventaja aporta el patrón Observer en el diagrama?',
          options: [
            { label: 'A', contentMarkdown: 'Bajo acoplamiento entre emisor y oyentes.', isCorrect: true, explanation: 'Permite añadir observadores.' },
            { label: 'B', contentMarkdown: 'Mayor duplicación de estado global.', isCorrect: false, explanation: 'No es su objetivo.' },
            { label: 'C', contentMarkdown: 'Elimina las interfaces del sistema.', isCorrect: false, explanation: 'Al contrario, se apoya en ellas.' },
            { label: 'D', contentMarkdown: 'Impide suscripciones dinámicas.', isCorrect: false, explanation: 'Sí permite suscripciones en tiempo de ejecución.' },
          ],
          generalExplanation: 'Observer desacopla el emisor de los componentes interesados en sus eventos.',
          studyTip: 'Identifica la interfaz de notificación.',
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(dsPayload) }] } }],
        }),
        { status: 200 },
      ),
    );

    const service = new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' }));
    const result = await service.generateSoftwareDesignQuestions({
      sourceTag: 'software_standards',
      topicTitle: 'Observer',
      contextText: 'Notificación desacoplada de eventos.',
      sourceCitation: 'GoF',
      license: 'CC BY 4.0',
      questionCount: 1,
    });

    expect(result.stimulus.contentType).toBe('diagram');
    expect(result.stimulus.bodyMarkdown).toContain('```mermaid');
    expect(result.questions).toHaveLength(1);
  });

  it('generates essay prompts and evaluates essays with rubric via AI', async () => {
    const promptPayload = {
      title: 'IA en las aulas',
      contextMarkdown: 'Las universidades debaten si restringir o integrar la inteligencia artificial en evaluaciones.',
      promptMarkdown: '¿Debe permitirse la IA generativa en exámenes universitarios?',
      studyTip: 'Presenta tu tesis en el primer párrafo.',
      rubricCriteria: ['Forma de expresión', 'Planteamiento definido', 'Organización'],
    };
    const evalPayload = {
      overallScore: 80,
      dimensions: [
        { dimension: 'forma_expresion', label: 'Forma de expresión', score: 80, feedback: 'Claro y preciso.' },
        { dimension: 'planteamiento_definido', label: 'Planteamiento definido', score: 80, feedback: 'Tesis explícita.' },
        { dimension: 'organizacion_texto', label: 'Organización del texto', score: 80, feedback: 'Buena estructura.' },
      ],
      recommendations: ['Incluir un ejemplo concreto adicional.'],
    };

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(promptPayload) }] } }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(evalPayload) }] } }],
          }),
          { status: 200 },
        ),
      );

    const service = new AiGeneratorService(createConfig({ GEMINI_API_KEY: 'gem-key' }));
    const created = await service.generateEssayPrompt({
      title: 'IA en educación',
      context: 'Debate sobre uso académico.',
      sourceCitation: 'Banco debate',
    });
    expect(created.questions[0]?.questionType).toBe('essay');

    const evaluation = await service.evaluateEssayWithRubric(
      'Texto de ensayo con suficientes palabras para probar la evaluación.',
      '¿Pregunta?',
    );
    expect(evaluation.overallScore).toBe(80);
  });
});
