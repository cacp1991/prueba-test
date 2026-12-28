import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiQuestionGeneratorPort } from '../ai-generator/ai-generator.port.js';
import { OpenMeteoSourceAdapter } from './open-meteo.adapter.js';

const mockOpenMeteoResponse = {
  daily: {
    time: ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'],
    shortwave_radiation_sum: [16.4, 18.2, 15.1, 19.7, 17.5],
    wind_speed_10m_max: [14.2, 18.6, 12.4, 21.0, 16.3],
    temperature_2m_max: [19.5, 20.1, 18.8, 21.4, 20.0],
  },
};

function createConfig(values: Record<string, string | undefined> = {}): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('OpenMeteoSourceAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses real-time daily series and generates deterministic verified table questions', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(mockOpenMeteoResponse), { status: 200 }),
    );

    const generateQuantitativeQuestions = vi.fn();
    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions,
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new OpenMeteoSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(batch.source).toBe('openmeteo');
    expect(batch.stimuli).toHaveLength(1);
    expect(batch.stimuli[0]?.contentType).toBe('table');
    expect(batch.stimuli[0]?.bodyMarkdown).toContain('12-17');
    expect(batch.questions).toHaveLength(3);
    expect(batch.resources[0]?.isOfficial).toBe(true);
    expect(generateQuantitativeQuestions).not.toHaveBeenCalled();
  });

  it('falls back to deterministic TypeScript questions when AI enrichment fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(mockOpenMeteoResponse), { status: 200 }),
    );

    const generateQuantitativeQuestions = vi
      .fn()
      .mockRejectedValueOnce(new Error('HTTP 503 from Gemini API'));
    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => true,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions,
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new OpenMeteoSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(generateQuantitativeQuestions).toHaveBeenCalledTimes(1);
    expect(batch.stimuli).toHaveLength(1);
    expect(batch.questions).toHaveLength(3);
    for (const q of batch.questions) {
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }
  });

  it('fails fast after at most 2 HTTP errors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('unavailable', { status: 503 }));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new OpenMeteoSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(batch.stimuli).toEqual([]);
    expect(batch.questions).toEqual([]);
  });
});
