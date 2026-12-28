import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiQuestionGeneratorPort } from '../ai-generator/ai-generator.port.js';
import { GutendexSourceAdapter } from './gutendex.adapter.js';

const sampleBookBody = [
  '*** START OF THE PROJECT GUTENBERG EBOOK EJEMPLO ***',
  Array.from(
    { length: 240 },
    (_, i) =>
      `Palabra${i} representa un argumento sólido sobre la convivencia ciudadana, el pensamiento crítico y el diálogo público.`,
  )
    .join(' ')
    .slice(0, 2_500),
  '*** END OF THE PROJECT GUTENBERG EBOOK EJEMPLO ***',
].join('\n\n');

const mockCatalogResponse = {
  count: 1,
  results: [
    {
      id: 9999,
      title: 'Ensayo de Prueba sobre Ciudadanía',
      authors: [{ name: 'Autor Clásico' }],
      formats: {
        'text/plain; charset=utf-8': 'https://www.gutenberg.org/files/9999/9999-0.txt',
      },
      languages: ['es'],
    },
  ],
};

function createConfig(values: Record<string, string | number | undefined> = {}): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

class TestableGutendexAdapter extends GutendexSourceAdapter {
  constructor(configService: ConfigService, aiGenerator: AiQuestionGeneratorPort) {
    super(configService, aiGenerator);
    this.retryBaseDelayMs = 0;
  }
}

describe('GutendexSourceAdapter', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('uses an 8-second timeout, retries transient failures, and caches catalog and book text', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('service busy', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(mockCatalogResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(sampleBookBody, { status: 200 }));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    // Fuerza siempre el mismo tópico para comprobar el acierto de caché en la 2.ª llamada.
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const adapter = new TestableGutendexAdapter(createConfig(), aiMock);

    const firstBatch = await adapter.fetchBatch('lectura-critica', 1);
    expect(firstBatch.stimuli).toHaveLength(1);
    expect(firstBatch.questions).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 1 fallo 503 + 1 catálogo OK + 1 libro OK
    expect(timeoutSpy).toHaveBeenCalledWith(8_000);

    // La segunda llamada debe resolverse al instante desde caché con 0 peticiones HTTP nuevas.
    const secondBatch = await adapter.fetchBatch('lectura-critica', 1);
    expect(secondBatch.stimuli).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('falls back to stale cached catalog and book text when upstream fails after TTL expiration', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(mockCatalogResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(sampleBookBody, { status: 200 }))
      .mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new TestableGutendexAdapter(
      createConfig({ GUTENDEX_CACHE_TTL_MS: 5_000, GUTENDEX_MAX_RETRIES: 1 }),
      aiMock,
    );

    const first = await adapter.fetchBatch('lectura-critica', 1);
    expect(first.stimuli).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Expira el TTL del catálogo para forzar intento de refresco, que falla con timeout.
    vi.advanceTimersByTime(6_000);
    const second = await adapter.fetchBatch('lectura-critica', 1);

    expect(second.stimuli).toHaveLength(1);
    expect(second.stimuli[0]?.title).toBe('Ensayo de Prueba sobre Ciudadanía');
    // 2 iniciales + 2 intentos del catálogo fallido (el texto del libro sigue fresco en caché 24 h).
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('opens circuit breaker after catalog timeout and resumes after cooldown', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'))
      .mockResolvedValueOnce(new Response(JSON.stringify(mockCatalogResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(sampleBookBody, { status: 200 }));

    const aiMock: AiQuestionGeneratorPort = {
      isConfigured: () => false,
      generateCriticalReadingQuestions: vi.fn(),
      generateQuantitativeQuestions: vi.fn(),
      generateExpertModuleQuestions: vi.fn(),
    };

    const adapter = new TestableGutendexAdapter(
      createConfig({ GUTENDEX_MAX_RETRIES: 0 }),
      aiMock,
    );

    // 1. Primer intento falla -> abre el circuit breaker por 15 min.
    const first = await adapter.fetchBatch('lectura-critica', 1);
    expect(first.stimuli).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 2. Durante el enfriamiento no realiza ninguna petición de red.
    vi.advanceTimersByTime(60_000);
    const duringCooldown = await adapter.fetchBatch('lectura-critica', 1);
    expect(duringCooldown.stimuli).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 3. Pasados los 15 min vuelve a consultar y se recupera.
    vi.advanceTimersByTime(15 * 60 * 1000);
    const recovered = await adapter.fetchBatch('lectura-critica', 1);
    expect(recovered.stimuli).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
