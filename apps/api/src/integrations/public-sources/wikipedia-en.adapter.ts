import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface WikipediaEnSummary {
  title?: string;
  extract?: string;
  content_urls?: {
    desktop?: {
      page?: string;
    };
  };
}

const ENGLISH_TOPICS = [
  'Public_transport',
  'Renewable_energy',
  'Library',
  'Tourism',
  'Coffee',
  'Bicycle',
  'Recycling',
  'Internet',
  'Solar_power',
  'Urban_park',
];

/**
 * Adaptador de Capa 1 para Inglés usando Wikipedia EN.
 * Alterna los formatos oficiales ICFES Saber Pro:
 * - Parte 3: conversación (opciones A–C)
 * - Parte 4: cloze / completar texto (opciones A–C)
 * - Parte 5: comprensión lectora (opciones A–C / A–D)
 */
@Injectable()
export class WikipediaEnSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'wikipedia_en' as const;
  private readonly logger = new Logger(WikipediaEnSourceAdapter.name);

  constructor(
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(_moduleSlug: string, _count: number): Promise<GeneratedContentBatch> {
    const topic = ENGLISH_TOPICS[Math.floor(Math.random() * ENGLISH_TOPICS.length)]!;
    let summary: WikipediaEnSummary | null = null;

    try {
      const response = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`,
        {
          headers: { 'User-Agent': 'SaberProSimulator/1.0 (educational project)' },
          signal: AbortSignal.timeout(7_000),
        },
      );
      if (response.ok) {
        summary = (await response.json()) as WikipediaEnSummary;
      }
    } catch (err) {
      this.logger.warn(
        `Wikipedia EN fetch failed for ${topic}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (!summary?.title || !summary.extract || summary.extract.length < 100) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const pageUrl =
      summary.content_urls?.desktop?.page ??
      `https://en.wikipedia.org/wiki/${encodeURIComponent(summary.title)}`;

    const modes = [
      {
        partLabel: 'Part 3 — Short conversations (A-C)',
        questionType: 'single_choice' as const,
        optionCount: 3 as const,
        contentType: 'conversation' as const,
      },
      {
        partLabel: 'Part 4 — Cloze grammar and vocabulary in context (A-C)',
        questionType: 'cloze' as const,
        optionCount: 3 as const,
        contentType: 'text' as const,
      },
      {
        partLabel: 'Part 5 — Reading comprehension (A-C)',
        questionType: 'single_choice' as const,
        optionCount: 3 as const,
        contentType: 'text' as const,
      },
    ];
    const mode = modes[Math.floor(Math.random() * modes.length)]!;

    const resources: GeneratedContentBatch['resources'] = [
      {
        title: `English Reading: ${summary.title}`,
        resourceType: 'reading',
        url: pageUrl,
        authorOrSource: 'Wikipedia (English)',
        license: 'CC BY-SA 4.0',
        summary: summary.extract.slice(0, 180) + (summary.extract.length > 180 ? '...' : ''),
        isOfficial: false,
      },
    ];

    if (this.aiGenerator.isConfigured()) {
      try {
        const generated = await this.aiGenerator.generateDomainQuestions({
          moduleSlug: 'ingles',
          sourceTag: 'wikipedia_en',
          title: summary.title,
          bodyMarkdown: summary.extract,
          contentType: mode.contentType,
          sourceCitation: `Wikipedia (EN). "${summary.title}".`,
          sourceUrl: pageUrl,
          license: 'CC BY-SA 4.0',
          questionCount: 3,
          questionType: mode.questionType,
          optionCount: mode.optionCount,
          partLabel: mode.partLabel,
        });
        return {
          source: this.sourceName,
          stimuli: [generated.stimulus],
          questions: generated.questions,
          resources,
        };
      } catch (err) {
        this.logger.warn(
          `AI generation failed for Wikipedia EN "${summary.title}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const stimKey = `wiki-en-${createHash('sha256').update(pageUrl).digest('hex').slice(0, 10)}`;
    const fp = createHash('sha256').update(`wiki-en|${pageUrl}`).digest('hex').slice(0, 22);

    return {
      source: this.sourceName,
      stimuli: [
        {
          clientKey: stimKey,
          title: summary.title,
          contentType: 'text',
          bodyMarkdown: summary.extract,
          sourceCitation: `Wikipedia (EN). "${summary.title}".`,
          sourceUrl: pageUrl,
          license: 'CC BY-SA 4.0',
        },
      ],
      questions: [
        {
          competencyName: 'Gramática y lectura en contexto',
          stimulusKey: stimKey,
          questionType: 'single_choice',
          difficulty: 'medium',
          promptMarkdown: `According to the text about "${summary.title}", what is its main purpose?`,
          generalExplanation: 'Encyclopedic summaries provide factual background and definitions about a topic.',
          studyTip: 'Focus on the opening sentence to identify the main topic and purpose.',
          origin: 'public_api',
          fingerprint: `wiki-en-${fp}`,
          options: [
            {
              label: 'A',
              contentMarkdown: `To give factual information about ${summary.title}.`,
              isCorrect: true,
              explanation: 'Correct: the paragraph introduces factual details objectively.',
            },
            {
              label: 'B',
              contentMarkdown: `To advertise a commercial product called ${summary.title}.`,
              isCorrect: false,
              explanation: 'There is no advertising language in the passage.',
            },
            {
              label: 'C',
              contentMarkdown: 'To complain about a personal travel experience.',
              isCorrect: false,
              explanation: 'The text uses an objective, informative register.',
            },
          ],
        },
      ],
      resources,
    };
  }
}
