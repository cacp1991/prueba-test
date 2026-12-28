import { Injectable } from '@nestjs/common';
import { isTitleRepeated, type GenerationContext } from '../ai-generator/question-similarity.util.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface WikipediaSummaryResponse {
  title?: string;
  extract?: string;
  content_urls?: {
    desktop?: {
      page?: string;
    };
  };
}

@Injectable()
export class WikipediaEsSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'wikipedia' as const;

  async fetchBatch(
    moduleSlug: string,
    count: number,
    context?: GenerationContext,
  ): Promise<GeneratedContentBatch> {
    const safeCount = Math.min(Math.max(count, 1), 3);
    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const resources: GeneratedContentBatch['resources'] = [];
    const questions: GeneratedContentBatch['questions'] = [];

    for (let i = 0; i < safeCount; i++) {
      const response = await fetch('https://es.wikipedia.org/api/rest_v1/page/random/summary', {
        headers: { 'User-Agent': 'SaberProSimulator/1.0 (educational project)' },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        continue;
      }

      const data = (await response.json()) as WikipediaSummaryResponse;
      if (!data.title || !data.extract || data.extract.length < 120) {
        continue;
      }
      if (isTitleRepeated(data.title, context?.previousStimulusTitles ?? [])) {
        continue;
      }

      const pageUrl =
        data.content_urls?.desktop?.page ??
        `https://es.wikipedia.org/wiki/${encodeURIComponent(data.title)}`;
      const key = `wiki-${moduleSlug}-${Date.now()}-${i}`;

      stimuli.push({
        clientKey: key,
        title: data.title,
        contentType: 'text',
        bodyMarkdown: data.extract,
        sourceCitation: `Wikipedia en español. "${data.title}".`,
        sourceUrl: pageUrl,
        license: 'CC BY-SA 4.0',
      });

      resources.push({
        title: `Lectura recomendada: ${data.title}`,
        resourceType: 'reading',
        url: pageUrl,
        authorOrSource: 'Wikipedia en español',
        license: 'CC BY-SA 4.0',
        summary: data.extract.slice(0, 180) + (data.extract.length > 180 ? '...' : ''),
        isOfficial: false,
      });

      questions.push({
        competencyName:
          moduleSlug === 'competencias-ciudadanas' ? 'Multiperspectivismo y argumentación' : 'Articulación global',
        stimulusKey: key,
        questionType: 'single_choice',
        difficulty: 'medium',
        origin: 'public_api',
        fingerprint: `wiki-${pageUrl.toLowerCase()}`,
        promptMarkdown: `Según el fragmento informativo titulado "${data.title}", ¿cuál es el propósito comunicativo principal del texto?`,
        generalExplanation:
          'Los resúmenes enciclopédicos buscan exponer de manera objetiva y sintética las características principales de un concepto, hecho o figura.',
        studyTip: 'Distingue entre textos expositivos/informativos, narrativos y argumentativos.',
        options: [
          {
            label: 'A',
            contentMarkdown: `Exponer información objetiva y contextual sobre ${data.title}.`,
            isCorrect: true,
            explanation: 'Correcta: el texto presenta una síntesis informativa con tono descriptivo.',
          },
          {
            label: 'B',
            contentMarkdown: `Persuadir al lector de prohibir toda investigación relacionada con ${data.title}.`,
            isCorrect: false,
            explanation: 'El fragmento no defiende una prohibición ni expresa tono persuasivo.',
          },
          {
            label: 'C',
            contentMarkdown: 'Narrar una ficción literaria sin relación con referentes reales.',
            isCorrect: false,
            explanation: 'Se trata de una entrada enciclopédica informativa, no de un relato ficcional.',
          },
          {
            label: 'D',
            contentMarkdown: 'Promocionar comercialmente un producto privado para la venta.',
            isCorrect: false,
            explanation: 'El texto carece de lenguaje publicitario o intención comercial.',
          },
        ],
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
