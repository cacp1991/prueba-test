import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiQuestionGeneratorPort } from '../ai-generator/ai-generator.port.js';
import { DatosGovSourceAdapter } from './datos-gov.adapter.js';

const mockTrmPayload = [
  { vigenciadesde: '2024-01-15T00:00:00.000', valor: '3900' },
  { vigenciadesde: '2024-04-15T00:00:00.000', valor: '3950' },
  { vigenciadesde: '2024-07-15T00:00:00.000', valor: '4050' },
  { vigenciadesde: '2024-09-15T00:00:00.000', valor: '4100' },
  { vigenciadesde: '2024-10-15T00:00:00.000', valor: '4200' },
];

function createConfig(values: Record<string, string | undefined> = {}): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('DatosGovSourceAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends X-App-Token when configured and builds verified TRM table questions', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(mockTrmPayload), { status: 200 }),
    );

    const generateQuantitativeQuestions = vi.fn();
    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions,
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new DatosGovSourceAdapter(
      createConfig({ DATOS_GOV_APP_TOKEN: 'socrata-token-123' }),
      aiMock,
    );
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callInit = fetchMock.mock.calls[0]?.[1];
    const headers = callInit?.headers as Record<string, string> | undefined;
    expect(headers?.['X-App-Token']).toBe('socrata-token-123');
    expect(batch.source).toBe('datosgov');
    expect(batch.stimuli).toHaveLength(1);
    expect(batch.stimuli[0]?.contentType).toBe('table');
    expect(batch.questions).toHaveLength(3);
    expect(batch.resources[0]?.isOfficial).toBe(true);
    expect(generateQuantitativeQuestions).not.toHaveBeenCalled();
  });

  it('supports both quarterly and monthly TRM aggregations with distinct titles', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(mockTrmPayload), { status: 200 }),
    );

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new DatosGovSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 2);

    expect(batch.stimuli).toHaveLength(2);
    expect(new Set(batch.stimuli.map((s) => s.title)).size).toBe(2);
    expect(batch.questions).toHaveLength(6);
  });

  it('falls back to deterministic TypeScript batch when AI enrichment fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(mockTrmPayload), { status: 200 }),
    );

    const generateQuantitativeQuestions = vi
      .fn()
      .mockRejectedValueOnce(new Error('HTTP 429 from Groq API'));
    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => true,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions,
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new DatosGovSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(generateQuantitativeQuestions).toHaveBeenCalledTimes(1);
    expect(batch.stimuli).toHaveLength(1);
    expect(batch.questions).toHaveLength(3);
  });

  it('returns an empty batch gracefully on HTTP error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('fail', { status: 503 }));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new DatosGovSourceAdapter(createConfig(), aiMock);
    const batch = await adapter.fetchBatch('razonamiento-cuantitativo', 1);

    expect(batch.stimuli).toEqual([]);
    expect(batch.questions).toEqual([]);
  });
});
