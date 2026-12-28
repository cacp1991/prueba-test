import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
  type GenerationContext,
} from '../ai-generator/ai-generator.port.js';
import {
  filterNovelQuestions,
  isLikelySpanishText,
  isTitleRepeated,
} from '../ai-generator/question-similarity.util.js';
import { TtlResponseCache } from './http-cache-retry.util.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';
import {
  countWords,
  extractCoherentExcerpt,
  reconstructOpenAlexAbstract,
} from './text-excerpt.util.js';

interface OpenAlexResponse {
  results?: Array<{
    id?: string;
    title?: string;
    doi?: string;
    publication_year?: number;
    abstract_inverted_index?: Record<string, number[]> | null;
    authorships?: Array<{ author?: { display_name?: string } }>;
    primary_location?: {
      source?: { display_name?: string };
      landing_page_url?: string;
    };
    open_access?: { oa_url?: string };
  }>;
}

const MODULE_QUERIES: Record<string, string> = {
  'lectura-critica': 'lectura critica argumentacion educacion superior',
  'razonamiento-cuantitativo': 'razonamiento cuantitativo estadistica ingenieria',
  'competencias-ciudadanas': 'educacion ciudadana democracia colombia',
  ingles: 'english language learning CEFR university bootcamp',
  'comunicacion-escrita': 'escritura academica argumentacion universidad',
  'diseno-de-software': 'arquitectura de software diseno sistemas',
  'estudio-proyectual': 'arquitectura bioclimatica urbanismo sostenible',
  'formulacion-proyectos-ingenieria': 'gestion proyectos ingenieria sostenibilidad',
  'formulacion-proyectos': 'evaluacion proyectos innovacion tecnologica',
};

const CRITICAL_READING_QUERIES = [
  'inteligencia artificial educacion superior etica',
  'lectura critica comprension universitaria',
  'sostenibilidad urbana tecnologia sociedad',
  'alfabetizacion digital desinformacion ciencia',
  'formacion tecnologica bootcamp empleo',
];

const OPENALEX_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas

@Injectable()
export class OpenAlexSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'openalex' as const;
  private readonly logger = new Logger(OpenAlexSourceAdapter.name);
  private readonly queryCache = new TtlResponseCache<OpenAlexResponse>(OPENALEX_CACHE_TTL_MS, 30);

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
    const isEnglish = moduleSlug === 'ingles';
    const lang = isEnglish ? 'en' : 'es';
    const fromYear = new Date().getFullYear() - 2;
    const query =
      moduleSlug === 'lectura-critica'
        ? (CRITICAL_READING_QUERIES[Math.floor(Math.random() * CRITICAL_READING_QUERIES.length)] ??
          MODULE_QUERIES[moduleSlug]!)
        : (MODULE_QUERIES[moduleSlug] ?? 'educacion superior tecnologia');

    const perPage = Math.min(Math.max(count * 3, 5), 15);
    const cacheKey = `${lang}:${fromYear}:${query}`;
    const apiKey = this.configService.get<string>('OPENALEX_API_KEY');
    const email = this.configService.get<string>('OPENALEX_EMAIL') ?? 'admin@example.com';

    let data: OpenAlexResponse | undefined = this.queryCache.getFresh(cacheKey);
    if (!data) {
      // Prioriza publicaciones de los últimos 2 años en el idioma del módulo.
      const filters = [
        `is_oa:true,has_abstract:true,language:${lang},from_publication_date:${fromYear}-01-01`,
        `is_oa:true,has_abstract:true,language:${lang}`,
      ];

      for (const filter of filters) {
        const params = new URLSearchParams({
          search: query,
          filter,
          'per-page': String(perPage),
        });
        if (apiKey) {
          params.set('api_key', apiKey);
        }
        const url = `https://api.openalex.org/works?${params.toString()}`;

        try {
          const response = await fetch(url, {
            headers: { 'User-Agent': `SaberProSimulator/1.0 (mailto:${email})` },
            signal: AbortSignal.timeout(10_000),
          });

          if (!response.ok) {
            continue;
          }

          const candidate = (await response.json()) as OpenAlexResponse;
          if ((candidate.results?.length ?? 0) > 0) {
            data = candidate;
            this.queryCache.set(cacheKey, data);
            break;
          }
        } catch (err) {
          this.logger.warn(
            `OpenAlex request failed: ${err instanceof Error ? err.message : String(err)}`,
          );
          break;
        }
      }

      if (!data) {
        data = this.queryCache.getStale(cacheKey);
      }
    }

    if (!data) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const targetPassages = Math.min(Math.max(count, 1), 2);
    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];
    const aiCandidates: Array<{
      title: string;
      bodyText: string;
      sourceCitation: string;
      sourceUrl: string;
    }> = [];

    const results = [...(data.results ?? [])].sort(() => Math.random() - 0.5);

    for (const work of results) {
      const resourceUrl =
        work.open_access?.oa_url ?? work.doi ?? work.primary_location?.landing_page_url;
      if (!work.title || !resourceUrl) {
        continue;
      }

      const sourceName = work.primary_location?.source?.display_name ?? 'OpenAlex Open Access';
      const year = work.publication_year ? ` (${work.publication_year})` : '';
      const firstAuthor = work.authorships?.[0]?.author?.display_name ?? 'OpenAlex';
      const citation = `${firstAuthor}${year}. ${work.title}. ${sourceName}.`;

      if (resources.length < 5) {
        resources.push({
          title: `${work.title}${year}`,
          resourceType: 'reading',
          url: resourceUrl,
          authorOrSource: sourceName,
          license: 'Open Access',
          summary: `Artículo académico de acceso abierto indexado en OpenAlex para reforzar ${moduleSlug}.`,
          isOfficial: false,
        });
      }

      if (moduleSlug !== 'lectura-critica' || aiCandidates.length >= targetPassages) {
        continue;
      }

      const abstractText = reconstructOpenAlexAbstract(work.abstract_inverted_index);
      const excerpt = extractCoherentExcerpt(abstractText, {
        minWords: 100,
        maxWords: 320,
      });

      if (countWords(excerpt) < 80) {
        continue;
      }

      // Evita repetir obras del último intento y garantiza español en Lectura Crítica.
      if (isTitleRepeated(work.title, context?.previousStimulusTitles ?? [])) {
        continue;
      }
      if (!isEnglish && !isLikelySpanishText(excerpt)) {
        continue;
      }

      if (this.aiGenerator.isConfigured()) {
        aiCandidates.push({
          title: work.title,
          bodyText: excerpt,
          sourceCitation: citation,
          sourceUrl: resourceUrl,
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
              license: 'Open Access (OpenAlex)',
              sourceTag: 'openalex',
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
          const title = aiCandidates[idx]?.title;
          const err = result.reason;
          this.logger.warn(
            `AI generation failed for OpenAlex work "${title}": ${err instanceof Error ? err.message : String(err)}`,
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
}
