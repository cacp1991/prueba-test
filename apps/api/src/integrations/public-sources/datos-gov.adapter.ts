import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import { buildProjectFinanceBatch } from '../project-engine/project-math.engine.js';
import {
  buildDeterministicBatchFromDataset,
  buildVerifiedSeedsFromSeries,
  roundTo,
  type QuantitativeDatasetInput,
  type QuantitativeSeriesRow,
} from '../quantitative-engine/quantitative-math.engine.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface DatosGovDatasetSpec {
  id: string;
  queryParams: string;
  title: string;
  contextIntro: string;
  labelColumn: string;
  valueColumn: string;
  unit: string;
  decimals: number;
  portalUrl: string;
  parseRows: (rows: Record<string, unknown>[]) => QuantitativeSeriesRow[];
}

function toFiniteNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/,/g, '.');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Agrupa registros diarios de TRM (`vigenciadesde`, `valor`) en promedios por período
 * (`quarter`: `YYYY-TN`, `month`: `YYYY-MM`).
 */
function aggregateTrmByPeriod(
  rows: Record<string, unknown>[],
  granularity: 'quarter' | 'month',
  maxPeriods: number,
): QuantitativeSeriesRow[] {
  const buckets = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    const dateStr = typeof row['vigenciadesde'] === 'string' ? row['vigenciadesde'] : '';
    const value = toFiniteNumber(row['valor']);
    const match = dateStr.match(/^(\d{4})-(\d{2})/);
    if (!match?.[1] || !match?.[2] || value === null || value <= 0) continue;

    const year = match[1];
    const month = Number(match[2]);
    const key =
      granularity === 'quarter'
        ? `${year}-T${Math.ceil(month / 3)}`
        : `${year}-${match[2]}`;
    const bucket = buckets.get(key) ?? { sum: 0, count: 0 };
    bucket.sum += value;
    bucket.count += 1;
    buckets.set(key, bucket);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-maxPeriods)
    .map(([label, bucket]) => ({
      label,
      value: roundTo(bucket.sum / bucket.count, 0),
    }));
}

/**
 * Catálogo curado sobre el conjunto verificado TRM (`32sa-8pi3`) en el Portal de Datos
 * Abiertos de Colombia (`datos.gov.co`, API Socrata SODA JSON).
 */
const DATOS_GOV_DATASETS: DatosGovDatasetSpec[] = [
  {
    id: '32sa-8pi3',
    queryParams: '$select=vigenciadesde,valor&$order=vigenciadesde DESC&$limit=365',
    title: 'Evolución trimestral de la TRM en Colombia (COP/USD)',
    contextIntro:
      'La tabla presenta el promedio reciente de la Tasa Representativa del Mercado (TRM) en pesos colombianos por dólar, agrupado por trimestre a partir de los datos oficiales de la Superintendencia Financiera en datos.gov.co.',
    labelColumn: 'Trimestre',
    valueColumn: 'TRM promedio',
    unit: 'COP',
    decimals: 0,
    portalUrl:
      'https://www.datos.gov.co/Econom-a-y-Finanzas/Tasa-de-Cambio-Representativa-del-Mercado-TRM/32sa-8pi3',
    parseRows: (rows) => aggregateTrmByPeriod(rows, 'quarter', 4),
  },
  {
    id: '32sa-8pi3',
    queryParams: '$select=vigenciadesde,valor&$order=vigenciadesde DESC&$limit=180',
    title: 'Evolución mensual de la TRM en Colombia (COP/USD)',
    contextIntro:
      'La tabla resume el promedio mensual reciente de la Tasa Representativa del Mercado (TRM) en pesos colombianos por dólar, calculado a partir de la serie oficial publicada por la Superintendencia Financiera en datos.gov.co.',
    labelColumn: 'Mes',
    valueColumn: 'TRM promedio',
    unit: 'COP',
    decimals: 0,
    portalUrl:
      'https://www.datos.gov.co/Econom-a-y-Finanzas/Tasa-de-Cambio-Representativa-del-Mercado-TRM/32sa-8pi3',
    parseRows: (rows) => aggregateTrmByPeriod(rows, 'month', 5),
  },
];

/**
 * Adaptador de Capa 1 para el Portal de Datos Abiertos de Colombia (`datos.gov.co`).
 * Soporta token Socrata opcional (`DATOS_GOV_APP_TOKEN`) para ampliar límites de tasa y
 * siempre valida las operaciones matemáticas en TypeScript antes de persistir preguntas.
 */
@Injectable()
export class DatosGovSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'datosgov' as const;
  private readonly logger = new Logger(DatosGovSourceAdapter.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const baseUrl =
      this.configService.get<string>('DATOS_GOV_BASE_URL') ?? 'https://www.datos.gov.co/resource';
    const appToken = this.configService.get<string>('DATOS_GOV_APP_TOKEN');
    const targetDatasets = Math.min(Math.max(count, 1), 2);
    const shuffled = [...DATOS_GOV_DATASETS].sort(() => Math.random() - 0.5);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];

    for (const spec of shuffled) {
      if (stimuli.length >= targetDatasets) {
        break;
      }

      const apiUrl = `${baseUrl.replace(/\/$/, '')}/${spec.id}.json?${spec.queryParams}`;
      const rows = await this.fetchDatasetRows(apiUrl, spec, appToken);
      if (rows.length < 4) {
        continue;
      }

      const dataset: QuantitativeDatasetInput = {
        title: spec.title,
        contextIntro: spec.contextIntro,
        labelColumn: spec.labelColumn,
        valueColumn: spec.valueColumn,
        unit: spec.unit,
        rows,
        sourceCitation: `Portal de Datos Abiertos de Colombia — Conjunto ${spec.id} (datos.gov.co).`,
        sourceUrl: spec.portalUrl,
        license: 'Datos Abiertos Colombia (Open Data)',
        sourceTag: 'datosgov',
        valueDecimals: spec.decimals,
      };

      resources.push({
        title: `${spec.title} — datos.gov.co`,
        resourceType: 'reading',
        url: spec.portalUrl,
        authorOrSource: 'Portal de Datos Abiertos de Colombia',
        license: 'Open Data',
        summary: `Fuente pública colombiana (${spec.id}) para practicar análisis cuantitativo y lectura crítica de tablas.`,
        isOfficial: true,
      });

      const seeds = buildVerifiedSeedsFromSeries(dataset, { randomizeVariant: true });
      if (seeds.length === 0) {
        continue;
      }

      if (moduleSlug === 'formulacion-proyectos') {
        const financeBatch = buildProjectFinanceBatch({
          sourceCitation: dataset.sourceCitation,
          sourceUrl: spec.portalUrl,
          license: 'Datos Abiertos Colombia (Open Data)',
          sourceTag: 'datosgov',
          contextNote: `${spec.title}: promedio reciente entre ${rows[0]!.value} y ${rows[rows.length - 1]!.value} ${spec.unit} (${rows[0]!.label}–${rows[rows.length - 1]!.label}).`,
        });
        if (this.aiGenerator.isConfigured()) {
          try {
            const generated = await this.aiGenerator.generateVerifiedProjectMathQuestions({
              stimulus: financeBatch.stimulus,
              seeds: financeBatch.seeds,
              sourceTag: 'datosgov',
            });
            stimuli.push(generated.stimulus);
            questions.push(...generated.questions);
            continue;
          } catch (err) {
            this.logger.warn(
              `AI finance enrichment failed for datos.gov.co ${spec.id}, using deterministic TS math: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
        stimuli.push(financeBatch.stimulus);
        questions.push(...financeBatch.fallbackQuestions);
        continue;
      }

      if (moduleSlug === 'razonamiento-cuantitativo' && this.aiGenerator.isConfigured()) {
        try {
          const generated = await this.aiGenerator.generateQuantitativeQuestions(dataset, seeds, 3);
          stimuli.push(generated.stimulus);
          questions.push(...generated.questions);
          this.logger.log(
            `datos.gov.co ${spec.id}: ${generated.aiAcceptedCount} AI-verified, ${generated.tsFallbackCount} TS-fallback (${generated.provider}).`,
          );
          continue;
        } catch (err) {
          this.logger.warn(
            `AI enrichment failed for datos.gov.co ${spec.id}, using deterministic TS math: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const deterministic = buildDeterministicBatchFromDataset(dataset, 3, true);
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

  private async fetchDatasetRows(
    apiUrl: string,
    spec: DatosGovDatasetSpec,
    appToken?: string,
  ): Promise<QuantitativeSeriesRow[]> {
    try {
      const headers: Record<string, string> = {
        'User-Agent': 'SaberProSimulator/1.0',
        Accept: 'application/json',
      };
      if (appToken) {
        headers['X-App-Token'] = appToken;
      }

      const response = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8_000),
      });

      if (!response.ok) {
        this.logger.warn(`datos.gov.co HTTP ${response.status} for dataset ${spec.id}`);
        return [];
      }

      const raw: unknown = await response.json();
      if (!Array.isArray(raw)) {
        return [];
      }

      return spec.parseRows(raw as Record<string, unknown>[]);
    } catch (err) {
      this.logger.warn(
        `datos.gov.co request failed for ${spec.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return [];
    }
  }
}
