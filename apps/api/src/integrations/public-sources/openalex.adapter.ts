import { Injectable } from '@nestjs/common';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface OpenAlexResponse {
  results?: Array<{
    id?: string;
    title?: string;
    doi?: string;
    publication_year?: number;
    primary_location?: {
      source?: { display_name?: string };
      landing_page_url?: string;
    };
    open_access?: { oa_url?: string };
  }>;
}

const MODULE_QUERIES: Record<string, string> = {
  'lectura-critica': 'critical reading comprehension education',
  'razonamiento-cuantitativo': 'quantitative reasoning statistics education',
  'competencias-ciudadanas': 'civic education democracy colombia',
  ingles: 'english language learning CEFR reading',
  'comunicacion-escrita': 'academic writing argumentation higher education',
  'diseno-de-software': 'clean architecture software design UML',
  'estudio-proyectual': 'bioclimatic architecture urban planning design',
  'formulacion-proyectos-ingenieria': 'engineering project management critical path sustainability',
  'formulacion-proyectos': 'project management earned value feasibility study',
};

@Injectable()
export class OpenAlexSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'openalex' as const;

  async fetchBatch(moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const query = MODULE_QUERIES[moduleSlug] ?? 'higher education assessment';
    const perPage = Math.min(Math.max(count, 1), 5);
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=is_oa:true&per-page=${perPage}`;

    const response = await fetch(url, {
      headers: { 'User-Agent': 'SaberProSimulator/1.0 (mailto:admin@example.com)' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const data = (await response.json()) as OpenAlexResponse;
    const resources: GeneratedContentBatch['resources'] = [];

    for (const work of data.results ?? []) {
      const resourceUrl = work.open_access?.oa_url ?? work.doi ?? work.primary_location?.landing_page_url;
      if (!work.title || !resourceUrl) {
        continue;
      }

      const sourceName = work.primary_location?.source?.display_name ?? 'OpenAlex Open Access';
      const year = work.publication_year ? ` (${work.publication_year})` : '';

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

    return {
      source: this.sourceName,
      stimuli: [],
      questions: [],
      resources,
    };
  }
}
