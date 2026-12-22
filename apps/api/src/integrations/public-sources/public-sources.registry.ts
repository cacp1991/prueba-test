import { Injectable } from '@nestjs/common';
import type { PublicSourceName } from '@app/shared';
import { ParametricQuestionGenerator } from '../parametric-generator/parametric-question.generator.js';
import { ConstitutionSourceAdapter } from './constitution.adapter.js';
import { DatamuseEnglishSourceAdapter } from './datamuse-english.adapter.js';
import { DatosGovSourceAdapter } from './datos-gov.adapter.js';
import { DebateTopicsSourceAdapter } from './debate-topics.adapter.js';
import { GutendexSourceAdapter } from './gutendex.adapter.js';
import { OpenAlexSourceAdapter } from './openalex.adapter.js';
import { OpenMeteoSourceAdapter } from './open-meteo.adapter.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';
import { SoftwareStandardsSourceAdapter } from './software-standards.adapter.js';
import { WikimediaProjectSourceAdapter } from './wikimedia-project.adapter.js';
import { WikipediaEnSourceAdapter } from './wikipedia-en.adapter.js';
import { WikipediaEsSourceAdapter } from './wikipedia-es.adapter.js';
import { WorldBankSourceAdapter } from './world-bank.adapter.js';

@Injectable()
export class PublicSourcesRegistry {
  private readonly adapters: Map<PublicSourceName, ContentSourcePort>;

  constructor(
    private readonly parametricGenerator: ParametricQuestionGenerator,
    wikipediaAdapter: WikipediaEsSourceAdapter,
    wikipediaEnAdapter: WikipediaEnSourceAdapter,
    datamuseAdapter: DatamuseEnglishSourceAdapter,
    openAlexAdapter: OpenAlexSourceAdapter,
    gutendexAdapter: GutendexSourceAdapter,
    worldBankAdapter: WorldBankSourceAdapter,
    datosGovAdapter: DatosGovSourceAdapter,
    openMeteoAdapter: OpenMeteoSourceAdapter,
    constitutionAdapter: ConstitutionSourceAdapter,
    wikimediaAdapter: WikimediaProjectSourceAdapter,
    debateAdapter: DebateTopicsSourceAdapter,
    softwareStandardsAdapter: SoftwareStandardsSourceAdapter,
  ) {
    this.adapters = new Map<PublicSourceName, ContentSourcePort>([
      ['wikipedia', wikipediaAdapter],
      ['wikipedia_en', wikipediaEnAdapter],
      ['datamuse', datamuseAdapter],
      ['openalex', openAlexAdapter],
      ['gutendex', gutendexAdapter],
      ['worldbank', worldBankAdapter],
      ['datosgov', datosGovAdapter],
      ['openmeteo', openMeteoAdapter],
      ['constitution', constitutionAdapter],
      ['wikimedia', wikimediaAdapter],
      ['debate', debateAdapter],
      ['software_standards', softwareStandardsAdapter],
    ]);
  }

  async fetch(source: PublicSourceName, moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    if (source === 'parametric') {
      if (!this.parametricGenerator.supports(moduleSlug)) {
        return { source: 'parametric', stimuli: [], questions: [], resources: [] };
      }
      const batch = this.parametricGenerator.generateBatchForModule(moduleSlug, count);
      return {
        source: 'parametric',
        stimuli: batch.stimuli,
        questions: batch.questions,
        resources: [],
      };
    }

    const adapter = this.adapters.get(source);
    if (!adapter) {
      return { source, stimuli: [], questions: [], resources: [] };
    }

    return adapter.fetchBatch(moduleSlug, count);
  }
}
