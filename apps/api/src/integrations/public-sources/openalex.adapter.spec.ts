import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiQuestionGeneratorPort } from '../ai-generator/ai-generator.port.js';
import { OpenAlexSourceAdapter } from './openalex.adapter.js';

function createConfig(): ConfigService {
  return { get: () => undefined } as unknown as ConfigService;
}

function buildInvertedIndex(text: string): Record<string, number[]> {
  const index: Record<string, number[]> = {};
  text.split(/\s+/).forEach((word, pos) => {
    const list = index[word] ?? [];
    list.push(pos);
    index[word] = list;
  });
  return index;
}

const spanishAbstract = Array.from(
  { length: 22 },
  () =>
    'Según la investigación universitaria reciente en Colombia, los estudiantes que participan en bootcamps tecnológicos fortalecen la lectura crítica mediante análisis riguroso de argumentos.',
).join(' ');

const englishAbstract = Array.from(
  { length: 22 },
  () =>
    'According to recent higher education research, students who attend software engineering bootcamps improve their analytical reading skills through structured projects.',
).join(' ');

describe('OpenAlexSourceAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests Spanish works from the last 2 years for lectura-critica and skips English abstracts', async () => {
    const expectedFromYear = new Date().getFullYear() - 2;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              title: 'English Abstract That Must Be Ignored',
              publication_year: expectedFromYear + 1,
              abstract_inverted_index: buildInvertedIndex(englishAbstract),
              open_access: { oa_url: 'https://example.org/en-paper' },
            },
            {
              title: 'Lectura crítica en universidades y bootcamps',
              publication_year: expectedFromYear + 1,
              abstract_inverted_index: buildInvertedIndex(spanishAbstract),
              open_access: { oa_url: 'https://example.org/es-paper' },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const generateCriticalReadingQuestions = vi.fn().mockImplementation(async (passage) => ({
      provider: 'groq',
      stimulus: {
        clientKey: 's1',
        title: passage.title,
        contentType: 'text',
        bodyMarkdown: passage.bodyText,
      },
      questions: [
        {
          competencyName: 'Articulación global',
          stimulusKey: 's1',
          questionType: 'single_choice',
          difficulty: 'medium',
          promptMarkdown: 'Según el texto universitario, ¿qué fortalece la participación en bootcamps?',
          generalExplanation: 'Explicación válida en español.',
          origin: 'public_api',
          fingerprint: 'fp-es-1',
          options: [],
        },
      ],
    }));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => true,
      generateCriticalReadingQuestions,
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new OpenAlexSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('lectura-critica', 1);

    const calledUrl = typeof fetchMock.mock.calls[0]?.[0] === 'string' ? fetchMock.mock.calls[0][0] : '';
    expect(calledUrl).toContain('language%3Aes');
    expect(calledUrl).toContain(`from_publication_date%3A${expectedFromYear}-01-01`);
    expect(generateCriticalReadingQuestions).toHaveBeenCalledTimes(1);
    expect(generateCriticalReadingQuestions.mock.calls[0]?.[0].title).toBe(
      'Lectura crítica en universidades y bootcamps',
    );
    expect(batch.questions).toHaveLength(1);
  });

  it('requests English works for the ingles module', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [] }), { status: 200 }),
    );
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [] }), { status: 200 }),
    );

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new OpenAlexSourceAdapter(createConfig(), aiMock);
    await adapter.fetchBatch('ingles', 1);

    const calledUrl = typeof fetchMock.mock.calls[0]?.[0] === 'string' ? fetchMock.mock.calls[0][0] : '';
    expect(calledUrl).toContain('language%3Aen');
  });

  it('caps candidates to 2 and runs AI question generation in parallel when count >= 2', async () => {
    const expectedFromYear = new Date().getFullYear() - 2;
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              title: 'Obra Uno sobre IA en Educación',
              publication_year: expectedFromYear + 1,
              abstract_inverted_index: buildInvertedIndex(spanishAbstract),
              open_access: { oa_url: 'https://example.org/es-1' },
            },
            {
              title: 'Obra Dos sobre Ética Digital Universitaria',
              publication_year: expectedFromYear + 1,
              abstract_inverted_index: buildInvertedIndex(spanishAbstract),
              open_access: { oa_url: 'https://example.org/es-2' },
            },
            {
              title: 'Obra Tres que debe quedar fuera por tope de 2',
              publication_year: expectedFromYear + 1,
              abstract_inverted_index: buildInvertedIndex(spanishAbstract),
              open_access: { oa_url: 'https://example.org/es-3' },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    let inFlight = 0;
    let maxInFlight = 0;
    const generateCriticalReadingQuestions = vi.fn().mockImplementation(async (passage) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 25));
      inFlight -= 1;
      return {
        provider: 'gemini',
        stimulus: {
          clientKey: `stim-${passage.title}`,
          title: passage.title,
          contentType: 'text',
          bodyMarkdown: passage.bodyText,
        },
        questions: [
          {
            competencyName: 'Articulación global',
            stimulusKey: `stim-${passage.title}`,
            questionType: 'single_choice',
            difficulty: 'medium',
            promptMarkdown: `Según "${passage.title}", ¿cuál es la conclusión principal?`,
            generalExplanation: 'Explicación válida en español.',
            origin: 'public_api',
            fingerprint: `fp-${passage.title}`,
            options: [],
          },
        ],
      };
    });

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => true,
      generateCriticalReadingQuestions,
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new OpenAlexSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('lectura-critica', 3);

    expect(generateCriticalReadingQuestions).toHaveBeenCalledTimes(2);
    expect(maxInFlight).toBe(2);
    expect(batch.stimuli).toHaveLength(2);
    expect(batch.questions).toHaveLength(2);
  });
});
