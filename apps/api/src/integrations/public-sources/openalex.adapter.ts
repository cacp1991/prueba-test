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
  'lectura-critica': 'critical reading argumentation philosophy education',
  'razonamiento-cuantitativo': 'quantitative reasoning statistics education',
  'competencias-ciudadanas': 'civic education democracy colombia',
  ingles: 'english language learning CEFR reading',
  'comunicacion-escrita': 'academic writing argumentation higher education',
  'diseno-de-software': 'clean architecture software design UML',
  'estudio-proyectual': 'bioclimatic architecture urban planning design',
  'formulacion-proyectos-ingenieria': 'engineering project management critical path sustainability',
  'formulacion-proyectos': 'project management earned value feasibility study',
};

const CRITICAL_READING_QUERIES = [
  'reading comprehension argumentation higher education',
  'ethics technology society critical analysis',
  'public health communication misinformation',
  'urban sustainability social equity essay',
  'cognitive bias decision making science',
];

@Injectable()
export class OpenAlexSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'openalex' as const;
  private readonly logger = new Logger(OpenAlexSourceAdapter.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const query =
      moduleSlug === 'lectura-critica'
        ? (CRITICAL_READING_QUERIES[Math.floor(Math.random() * CRITICAL_READING_QUERIES.length)] ??
          MODULE_QUERIES[moduleSlug]!)
        : (MODULE_QUERIES[moduleSlug] ?? 'higher education assessment');

    const perPage = Math.min(Math.max(count * 3, 5), 15);
    const params = new URLSearchParams({
      search: query,
      filter: 'is_oa:true,has_abstract:true',
      'per-page': String(perPage),
    });

    const apiKey = this.configService.get<string>('OPENALEX_API_KEY');
    if (apiKey) {
      params.set('api_key', apiKey);
    }

    const email = this.configService.get<string>('OPENALEX_EMAIL') ?? 'admin@example.com';
    const url = `https://api.openalex.org/works?${params.toString()}`;

    let data: OpenAlexResponse;
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': `SaberProSimulator/1.0 (mailto:${email})` },
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
      }

      data = (await response.json()) as OpenAlexResponse;
    } catch (err) {
      this.logger.warn(
        `OpenAlex request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const targetPassages = Math.min(Math.max(count, 1), 3);
    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];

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

      if (
        (moduleSlug !== 'lectura-critica' &&
          moduleSlug !== 'diseno-de-software' &&
          moduleSlug !== 'formulacion-proyectos-ingenieria') ||
        stimuli.length >= targetPassages
      ) {
        continue;
      }

      const abstractText = reconstructOpenAlexAbstract(work.abstract_inverted_index);
      const excerpt = extractCoherentExcerpt(abstractText, {
        minWords: 80,
        maxWords: 320,
      });

      if (countWords(excerpt) < 60) {
        continue;
      }

      if (this.aiGenerator.isConfigured()) {
        try {
          if (moduleSlug === 'lectura-critica') {
            const generated = await this.aiGenerator.generateCriticalReadingQuestions(
              {
                title: work.title,
                bodyText: excerpt,
                sourceCitation: citation,
                sourceUrl: resourceUrl,
                license: 'Open Access (OpenAlex)',
                sourceTag: 'openalex',
              },
              3,
            );
            stimuli.push(generated.stimulus);
            questions.push(...generated.questions);
          } else if (moduleSlug === 'diseno-de-software') {
            const generated = await this.aiGenerator.generateSoftwareDesignQuestions({
              sourceTag: 'openalex',
              topicTitle: work.title,
              contextText: excerpt,
              sourceCitation: citation,
              sourceUrl: resourceUrl,
              license: 'Open Access (OpenAlex)',
              questionCount: 3,
            });
            stimuli.push(generated.stimulus);
            questions.push(...generated.questions);
          } else if (moduleSlug === 'formulacion-proyectos-ingenieria') {
            const generated = await this.aiGenerator.generateDomainQuestions({
              moduleSlug: 'formulacion-proyectos-ingenieria',
              sourceTag: 'openalex',
              title: work.title,
              bodyMarkdown: excerpt,
              contentType: 'text',
              sourceCitation: citation,
              sourceUrl: resourceUrl,
              license: 'Open Access (OpenAlex)',
              questionCount: 3,
            });
            stimuli.push(generated.stimulus);
            questions.push(...generated.questions);
          }
        } catch (err) {
          this.logger.warn(
            `AI generation failed for OpenAlex work "${work.title}": ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    return {
      source: this.sourceName,
      stimuli,
      questions,
      resources,
    };
  }
}
