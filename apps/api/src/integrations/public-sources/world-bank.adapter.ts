import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import {
  buildDeterministicBatchFromDataset,
  buildVerifiedSeedsFromSeries,
  roundTo,
  type QuantitativeDatasetInput,
  type QuantitativeSeriesRow,
} from '../quantitative-engine/quantitative-math.engine.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface WorldBankIndicatorSpec {
  code: string;
  title: string;
  contextIntro: string;
  valueColumn: string;
  unit: string;
  /** Divisor aplicado al valor crudo para obtener una tabla legible (ej. 1_000_000 para millones). */
  divisor: number;
  decimals: number;
}

interface WorldBankRow {
  date?: string;
  value?: number | null;
}

/**
 * Catálogo curado de indicadores oficiales del Banco Mundial para Colombia (`COL`).
 * Todos son de acceso abierto bajo licencia CC BY 4.0 y no requieren API Key.
 */
const WORLD_BANK_INDICATORS: WorldBankIndicatorSpec[] = [
  {
    code: 'SP.POP.TOTL',
    title: 'Población total de Colombia según el Banco Mundial',
    contextIntro:
      'La siguiente tabla presenta la evolución de la población total de Colombia (en millones de habitantes) reportada por el Banco Mundial.',
    valueColumn: 'Población',
    unit: 'millones',
    divisor: 1_000_000,
    decimals: 2,
  },
  {
    code: 'NY.GDP.PCAP.CD',
    title: 'PIB per cápita de Colombia (USD corrientes)',
    contextIntro:
      'El Banco Mundial publica la serie anual del Producto Interno Bruto (PIB) per cápita de Colombia expresado en dólares corrientes.',
    valueColumn: 'PIB per cápita',
    unit: 'USD',
    divisor: 1,
    decimals: 0,
  },
  {
    code: 'IT.NET.USER.ZS',
    title: 'Personas que usan internet en Colombia (% de población)',
    contextIntro:
      'La tabla muestra el porcentaje estimado de la población colombiana con acceso a internet según indicadores del Banco Mundial.',
    valueColumn: 'Usuarios de internet',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'EG.ELC.ACCS.ZS',
    title: 'Acceso a energía eléctrica en Colombia (% de población)',
    contextIntro:
      'Los siguientes datos abiertos del Banco Mundial reflejan la cobertura de energía eléctrica en Colombia durante los últimos años reportados.',
    valueColumn: 'Cobertura eléctrica',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'EG.FEC.RNEW.ZS',
    title: 'Consumo de energía renovable en Colombia (% del total)',
    contextIntro:
      'La tabla presenta la participación de fuentes renovables en el consumo final de energía en Colombia reportada por el Banco Mundial.',
    valueColumn: 'Energía renovable',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'SL.UEM.TOTL.ZS',
    title: 'Tasa de desempleo total en Colombia (% población activa)',
    contextIntro:
      'Serie histórica de la tasa de desempleo total en Colombia (estimación modelada OIT) recopilada por el Banco Mundial.',
    valueColumn: 'Desempleo',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
];

/**
 * Adaptador de Capa 1 para la API abierta del Banco Mundial (`api.worldbank.org/v2`).
 * Descarga series reales de Colombia, calcula las respuestas exactas en TypeScript y,
 * opcionalmente, enriquece la redacción con IA (con respaldo determinista automático).
 */
@Injectable()
export class WorldBankSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'worldbank' as const;
  private readonly logger = new Logger(WorldBankSourceAdapter.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const baseUrl =
      this.configService.get<string>('WORLDBANK_BASE_URL') ?? 'https://api.worldbank.org/v2';
    const targetDatasets = Math.min(Math.max(count, 1), 3);
    const shuffled = [...WORLD_BANK_INDICATORS].sort(() => Math.random() - 0.5);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];
    // Corta rápido si Banco Mundial está lento o caído para no bloquear la creación del examen.
    const MAX_FAILED_ATTEMPTS = 2;
    let failedAttempts = 0;

    for (const spec of shuffled) {
      if (stimuli.length >= targetDatasets || failedAttempts >= MAX_FAILED_ATTEMPTS) {
        break;
      }

      const indicatorUrl = `https://data.worldbank.org/indicator/${spec.code}?locations=CO`;
      const apiUrl = `${baseUrl.replace(/\/$/, '')}/country/COL/indicator/${encodeURIComponent(spec.code)}?format=json&per_page=12&date=2015:2024`;

      const rows = await this.fetchIndicatorRows(apiUrl, spec);
      if (rows.length < 4) {
        failedAttempts += 1;
        continue;
      }

      const firstYear = rows[0]!.label;
      const lastYear = rows[rows.length - 1]!.label;
      const dataset: QuantitativeDatasetInput = {
        title: `${spec.title} (${firstYear}–${lastYear})`,
        contextIntro: spec.contextIntro,
        labelColumn: 'Año',
        valueColumn: spec.valueColumn,
        unit: spec.unit,
        rows,
        sourceCitation: `Banco Mundial — Indicador ${spec.code} (Colombia, ${firstYear}–${lastYear}).`,
        sourceUrl: indicatorUrl,
        license: 'CC BY 4.0',
        sourceTag: 'worldbank',
        valueDecimals: spec.decimals,
      };

      resources.push({
        title: `${spec.title} — Banco Mundial`,
        resourceType: 'reading',
        url: indicatorUrl,
        authorOrSource: 'Banco Mundial Open Data',
        license: 'CC BY 4.0',
        summary: `Serie estadística oficial de Colombia (${spec.code}) para practicar interpretación de datos y variaciones porcentuales.`,
        isOfficial: true,
      });

      const seeds = buildVerifiedSeedsFromSeries(dataset);
      if (seeds.length === 0) {
        continue;
      }

      if (moduleSlug === 'razonamiento-cuantitativo' && this.aiGenerator.isConfigured()) {
        try {
          const generated = await this.aiGenerator.generateQuantitativeQuestions(dataset, seeds, 3);
          stimuli.push(generated.stimulus);
          questions.push(...generated.questions);
          this.logger.log(
            `WorldBank ${spec.code}: ${generated.aiAcceptedCount} AI-verified, ${generated.tsFallbackCount} TS-fallback (${generated.provider}).`,
          );
          continue;
        } catch (err) {
          this.logger.warn(
            `AI enrichment failed for WorldBank ${spec.code}, using deterministic TS math: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const deterministic = buildDeterministicBatchFromDataset(dataset, 3);
      stimuli.push(deterministic.stimulus);
      questions.push(...deterministic.questions);
    }

    return {
      source: this.sourceName,
      stimuli,
      questions,
      resources,
    };
  }

  private async fetchIndicatorRows(
    apiUrl: string,
    spec: WorldBankIndicatorSpec,
  ): Promise<QuantitativeSeriesRow[]> {
    try {
      const response = await fetch(apiUrl, {
        headers: { 'User-Agent': 'SaberProSimulator/1.0' },
        signal: AbortSignal.timeout(6_000),
      });

      if (!response.ok) {
        this.logger.warn(`WorldBank HTTP ${response.status} for indicator ${spec.code}`);
        return [];
      }

      // La API v2 del Banco Mundial responde una tupla JSON: [metadata, registros[]].
      const payload: unknown = await response.json();
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
        return [];
      }

      const rawRows = payload[1] as WorldBankRow[];
      return rawRows
        .filter(
          (row): row is { date: string; value: number } =>
            typeof row?.date === 'string' &&
            typeof row?.value === 'number' &&
            Number.isFinite(row.value) &&
            row.value > 0,
        )
        .sort((a, b) => Number(a.date) - Number(b.date))
        .slice(-5)
        .map((row) => ({
          label: row.date,
          value: roundTo(row.value / spec.divisor, spec.decimals),
        }));
    } catch (err) {
      this.logger.warn(
        `WorldBank request failed for ${spec.code}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return [];
    }
  }
}
