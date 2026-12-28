import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiQuestionGeneratorPort } from '../ai-generator/ai-generator.port.js';
import { WorldBankSourceAdapter } from './world-bank.adapter.js';

const mockWorldBankPayload = [
  { page: 1, pages: 1, total: 5 },
  [
    { date: '2024', value: 76.5 },
    { date: '2023', value: 73.0 },
    { date: '2022', value: 69.2 },
    { date: '2021', value: 65.0 },
    { date: '2020', value: null },
  ],
];

function createConfig(values: Record<string, string | undefined> = {}): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

function buildMockPayload(input: string | URL | Request): unknown {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.includes('SP.POP.TOTL')) {
    return [
      { page: 1, pages: 1, total: 5 },
      [
        { date: '2024', value: 52_600_000 },
        { date: '2023', value: 52_100_000 },
        { date: '2022', value: 51_500_000 },
        { date: '2021', value: 50_900_000 },
        { date: '2020', value: null },
      ],
    ];
  }
  return mockWorldBankPayload;
}

describe('WorldBankSourceAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses World Bank tuple responses using mrnev=5 and builds verified questions without AI', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input) => new Response(JSON.stringify(buildMockPayload(input)), { status: 200 }),
    );

    const generateQuantitativeQuestions = vi.fn();
    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions,
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new WorldBankSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    const calledUrl = typeof fetchMock.mock.calls[0]?.[0] === 'string' ? fetchMock.mock.calls[0][0] : '';
    expect(calledUrl).toContain('mrnev=5');
    expect(calledUrl).not.toContain('2015:2024');
    expect(batch.source).toBe('worldbank');
    expect(batch.stimuli).toHaveLength(1);
    expect(batch.stimuli[0]?.contentType).toBe('table');
    expect(batch.questions).toHaveLength(3);
    expect(batch.resources).toHaveLength(1);
    expect(batch.resources[0]?.isOfficial).toBe(true);
    expect(generateQuantitativeQuestions).not.toHaveBeenCalled();
  });

  it('falls back to deterministic TypeScript questions when AI enrichment throws', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input) => new Response(JSON.stringify(buildMockPayload(input)), { status: 200 }),
    );

    const generateQuantitativeQuestions = vi
      .fn()
      .mockRejectedValueOnce(new Error('HTTP 404 from Gemini API'));
    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => true,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions,
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new WorldBankSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(generateQuantitativeQuestions).toHaveBeenCalledTimes(1);
    expect(batch.stimuli).toHaveLength(1);
    expect(batch.questions).toHaveLength(3);
    for (const q of batch.questions) {
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }
  });

  it('fails fast after at most 2 failed attempts when the World Bank API fails', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('error', { status: 500 }));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new WorldBankSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(batch.stimuli).toEqual([]);
    expect(batch.questions).toEqual([]);
  });
});
