import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
  type GenerationContext,
} from '../ai-generator/ai-generator.port.js';
import {
  filterNovelQuestions,
  isTitleRepeated,
} from '../ai-generator/question-similarity.util.js';
import { fetchWithRetry, TtlResponseCache } from './http-cache-retry.util.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';
import {
  countWords,
  extractCoherentExcerpt,
  stripGutenbergBoilerplate,
} from './text-excerpt.util.js';

interface GutendexBook {
  id: number;
  title: string;
  authors?: Array<{ name: string; birth_year?: number | null; death_year?: number | null }>;
  formats?: Record<string, string>;
  languages?: string[];
  copyright?: boolean;
}

interface GutendexResponse {
  count?: number;
  results?: GutendexBook[];
}

const TOPICS = ['philosophy', 'literature', 'history', 'essays', 'ethics'];
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_RETRIES = 1;
const DEFAULT_LIST_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const DEFAULT_BOOK_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const DEFAULT_CIRCUIT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutos

/**
 * Adaptador de Capa 1 para Gutendex (Project Gutenberg).
 * Implementa caché en memoria con TTL (catálogo + texto limpio del libro), timeout de 8 s,
 * circuit breaker temporal ante caídas, reintentos con backoff exponencial y generación IA paralela.
 */
@Injectable()
export class GutendexSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'gutendex' as const;
  private readonly logger = new Logger(GutendexSourceAdapter.name);
  private readonly listCache = new TtlResponseCache<GutendexResponse>(DEFAULT_LIST_CACHE_TTL_MS, 40);
  private readonly bookBodyCache = new TtlResponseCache<string>(DEFAULT_BOOK_CACHE_TTL_MS, 60);
  private circuitOpenUntil = 0;
  protected retryBaseDelayMs = 600;
  protected circuitCooldownMs = DEFAULT_CIRCUIT_COOLDOWN_MS;

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(
    moduleSlug: string,
    count: number,
    context?: GenerationContext,
  ): Promise<GeneratedContentBatch> {
    const baseUrl = this.configService.get<string>('GUTENDEX_BASE_URL') ?? 'https://gutendex.com';
    const timeoutMs = this.configService.get<number>('GUTENDEX_TIMEOUT_MS') ?? DEFAULT_TIMEOUT_MS;
    const maxRetries =
      this.configService.get<number>('GUTENDEX_MAX_RETRIES') ?? DEFAULT_MAX_RETRIES;
    const cacheTtlMs =
      this.configService.get<number>('GUTENDEX_CACHE_TTL_MS') ?? DEFAULT_LIST_CACHE_TTL_MS;

    const language = moduleSlug === 'ingles' ? 'en' : 'es';
    const topic = TOPICS[Math.floor(Math.random() * TOPICS.length)] ?? 'literature';
    const targetPassages = Math.min(Math.max(count, 1), 2);

    const listUrl = `${baseUrl.replace(/\/$/, '')}/books?languages=${language}&topic=${encodeURIComponent(topic)}`;
    const listCacheKey = `${baseUrl.replace(/\/$/, '')}|${language}|${topic}`;

    const data = await this.fetchCatalogList(
      listUrl,
      listCacheKey,
      timeoutMs,
      maxRetries,
      cacheTtlMs,
    );
    if (!data) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const candidates = (data.results ?? []).filter((book) => Boolean(this.findPlainTextUrl(book)));
    if (candidates.length === 0) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    // Mezcla candidatos para maximizar variedad usando incluso listas cacheadas.
    const shuffled = [...candidates].sort(() => Math.random() - 0.5);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];
    const aiCandidates: Array<{
      bookId: number;
      title: string;
      bodyText: string;
      sourceCitation: string;
      sourceUrl: string;
    }> = [];
    const useAiGeneration = moduleSlug === 'lectura-critica' && this.aiGenerator.isConfigured();

    for (const book of shuffled) {
      if (aiCandidates.length + stimuli.length >= targetPassages) {
        break;
      }

      const textUrl = this.findPlainTextUrl(book);
      if (!textUrl) continue;

      if (isTitleRepeated(book.title, context?.previousStimulusTitles ?? [])) {
        continue;
      }

      const author = book.authors?.[0]?.name ?? 'Autor clásico';
      const citation = `${author}. ${book.title}. Project Gutenberg (ID ${book.id}).`;
      const bookUrl = `https://www.gutenberg.org/ebooks/${book.id}`;

      resources.push({
        title: `${book.title} — ${author}`,
        resourceType: 'reading',
        url: bookUrl,
        authorOrSource: 'Project Gutenberg / Gutendex',
        license: 'Public Domain',
        summary: `Obra de dominio público obtenida desde Gutendex para fortalecer ${moduleSlug}.`,
        isOfficial: false,
      });

      const excerpt = await this.fetchExcerpt(textUrl, timeoutMs, maxRetries);
      if (!excerpt || countWords(excerpt) < 100) {
        continue;
      }

      if (useAiGeneration) {
        aiCandidates.push({
          bookId: book.id,
          title: book.title,
          bodyText: excerpt,
          sourceCitation: citation,
          sourceUrl: bookUrl,
        });
      } else {
        stimuli.push({
          title: book.title,
          contentType: 'text',
          bodyMarkdown: excerpt,
          sourceCitation: citation,
          sourceUrl: bookUrl,
          license: 'Public Domain',
        });
      }
    }

    if (aiCandidates.length > 0) {
      const settled = await Promise.allSettled(
        aiCandidates.map((candidate) =>
          this.aiGenerator.generateCriticalReadingQuestions(
            {
              title: candidate.title,
              bodyText: candidate.bodyText,
              sourceCitation: candidate.sourceCitation,
              sourceUrl: candidate.sourceUrl,
              license: 'Public Domain',
              sourceTag: 'gutendex',
            },
            3,
            context,
          ),
        ),
      );

      settled.forEach((result, idx) => {
        if (result.status === 'fulfilled') {
          const filtered = filterNovelQuestions(
            result.value.questions,
            [result.value.stimulus],
            context,
          );
          stimuli.push(...filtered.stimuli);
          questions.push(...filtered.questions);
        } else {
          const bookId = aiCandidates[idx]?.bookId;
          const err = result.reason;
          this.logger.warn(
            `AI generation failed for Gutendex book ${bookId}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      });
    }

    return {
      source: this.sourceName,
      stimuli,
      questions,
      resources,
    };
  }

  /**
   * Obtiene el catálogo de Gutendex priorizando caché en memoria (TTL), circuit breaker
   * ante caídas recientes, luego red con timeout + reintentos, y respaldo *stale*.
   */
  private async fetchCatalogList(
    listUrl: string,
    cacheKey: string,
    timeoutMs: number,
    maxRetries: number,
    cacheTtlMs: number,
  ): Promise<GutendexResponse | null> {
    const cached = this.listCache.getFresh(cacheKey);
    if (cached) {
      return cached;
    }

    if (Date.now() < this.circuitOpenUntil) {
      this.logger.warn('Gutendex circuit breaker is open; skipping upstream catalog request.');
      return this.listCache.getStale(cacheKey) ?? null;
    }

    try {
      const response = await fetchWithRetry(
        listUrl,
        { headers: { 'User-Agent': 'SaberProSimulator/1.0' } },
        {
          timeoutMs,
          maxRetries,
          baseDelayMs: this.retryBaseDelayMs,
          onRetry: (attempt, reason) =>
            this.logger.warn(`Retrying Gutendex catalog (attempt ${attempt}/${maxRetries}): ${reason}`),
        },
      );

      if (!response.ok) {
        this.circuitOpenUntil = Date.now() + this.circuitCooldownMs;
        this.logger.warn(`Gutendex catalog returned HTTP ${response.status}`);
        return this.listCache.getStale(cacheKey) ?? null;
      }

      const data = (await response.json()) as GutendexResponse;
      this.circuitOpenUntil = 0;
      this.listCache.set(cacheKey, data, cacheTtlMs);
      return data;
    } catch (err) {
      this.circuitOpenUntil = Date.now() + this.circuitCooldownMs;
      this.logger.warn(
        `Gutendex list request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return this.listCache.getStale(cacheKey) ?? null;
    }
  }

  private findPlainTextUrl(book: GutendexBook): string | null {
    const formats = book.formats ?? {};
    const preferredKeys = [
      'text/plain; charset=utf-8',
      'text/plain; charset=us-ascii',
      'text/plain',
    ];
    for (const key of preferredKeys) {
      const value = formats[key];
      if (value && !value.endsWith('.zip')) {
        return value;
      }
    }
    const fallback = Object.entries(formats).find(
      ([mime, url]) => mime.startsWith('text/plain') && !url.endsWith('.zip'),
    );
    return fallback?.[1] ?? null;
  }

  /**
   * Descarga y cachea el cuerpo limpio del libro para extraer fragmentos aleatorios en < 1 ms
   * en pruebas posteriores sin volver a descargar el archivo completo.
   */
  private async fetchExcerpt(
    textUrl: string,
    timeoutMs: number,
    maxRetries: number,
  ): Promise<string | null> {
    let body = this.bookBodyCache.getFresh(textUrl);

    if (!body) {
      try {
        const response = await fetchWithRetry(
          textUrl,
          { headers: { 'User-Agent': 'SaberProSimulator/1.0' } },
          {
            timeoutMs,
            maxRetries,
            baseDelayMs: this.retryBaseDelayMs,
            onRetry: (attempt, reason) =>
              this.logger.warn(
                `Retrying Gutendex book text (attempt ${attempt}/${maxRetries}): ${reason}`,
              ),
          },
        );

        if (!response.ok) {
          body = this.bookBodyCache.getStale(textUrl);
        } else {
          const rawText = await response.text();
          body = stripGutenbergBoilerplate(rawText);
          if (body.length > 0) {
            this.bookBodyCache.set(textUrl, body);
          }
        }
      } catch (err) {
        this.logger.warn(
          `Gutendex book request failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        body = this.bookBodyCache.getStale(textUrl);
      }
    }

    if (!body) return null;

    const excerpt = extractCoherentExcerpt(body, {
      minWords: 160,
      maxWords: 320,
      preferRandomOffset: true,
    });
    return excerpt || null;
  }
}
