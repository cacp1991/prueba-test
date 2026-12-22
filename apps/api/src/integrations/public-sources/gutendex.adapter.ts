import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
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

@Injectable()
export class GutendexSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'gutendex' as const;
  private readonly logger = new Logger(GutendexSourceAdapter.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const baseUrl = this.configService.get<string>('GUTENDEX_BASE_URL') ?? 'https://gutendex.com';
    const language = moduleSlug === 'ingles' ? 'en' : 'es';
    const topic = TOPICS[Math.floor(Math.random() * TOPICS.length)] ?? 'literature';
    const targetPassages = Math.min(Math.max(count, 1), 3);

    const listUrl = `${baseUrl.replace(/\/$/, '')}/books?languages=${language}&topic=${encodeURIComponent(topic)}`;

    let data: GutendexResponse;
    try {
      const response = await fetch(listUrl, {
        headers: { 'User-Agent': 'SaberProSimulator/1.0' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
      }
      data = (await response.json()) as GutendexResponse;
    } catch (err) {
      this.logger.warn(
        `Gutendex list request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const candidates = (data.results ?? []).filter((book) => Boolean(this.findPlainTextUrl(book)));
    if (candidates.length === 0) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    // Shuffle candidate books to maximize variety across sync calls
    const shuffled = [...candidates].sort(() => Math.random() - 0.5);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];

    for (const book of shuffled) {
      if (stimuli.length >= targetPassages) {
        break;
      }

      const textUrl = this.findPlainTextUrl(book);
      if (!textUrl) continue;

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

      const excerpt = await this.fetchExcerpt(textUrl);
      if (!excerpt || countWords(excerpt) < 100) {
        continue;
      }

      if (moduleSlug === 'lectura-critica' && this.aiGenerator.isConfigured()) {
        try {
          const generated = await this.aiGenerator.generateCriticalReadingQuestions(
            {
              title: book.title,
              bodyText: excerpt,
              sourceCitation: citation,
              sourceUrl: bookUrl,
              license: 'Public Domain',
              sourceTag: 'gutendex',
            },
            3,
          );
          stimuli.push(generated.stimulus);
          questions.push(...generated.questions);
        } catch (err) {
          this.logger.warn(
            `AI generation failed for Gutendex book ${book.id}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      } else if (moduleSlug === 'ingles' && this.aiGenerator.isConfigured()) {
        try {
          const isCloze = Math.random() < 0.5;
          const generated = await this.aiGenerator.generateDomainQuestions({
            moduleSlug: 'ingles',
            sourceTag: 'gutendex',
            title: book.title,
            bodyMarkdown: excerpt,
            contentType: 'text',
            sourceCitation: citation,
            sourceUrl: bookUrl,
            license: 'Public Domain',
            questionCount: 3,
            questionType: isCloze ? 'cloze' : 'single_choice',
            optionCount: isCloze ? 3 : 4,
            partLabel: isCloze
              ? 'Part 4 — Cloze text completion (A-C)'
              : 'Part 5 — Reading comprehension (A-D)',
          });
          stimuli.push(generated.stimulus);
          questions.push(...generated.questions);
        } catch (err) {
          this.logger.warn(
            `AI English generation failed for Gutendex book ${book.id}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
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

    return {
      source: this.sourceName,
      stimuli,
      questions,
      resources,
    };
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

  private async fetchExcerpt(textUrl: string): Promise<string | null> {
    try {
      const response = await fetch(textUrl, {
        headers: { 'User-Agent': 'SaberProSimulator/1.0' },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return null;

      const rawText = await response.text();
      const body = stripGutenbergBoilerplate(rawText);
      const excerpt = extractCoherentExcerpt(body, {
        minWords: 160,
        maxWords: 320,
        preferRandomOffset: true,
      });
      return excerpt || null;
    } catch {
      return null;
    }
  }
}
