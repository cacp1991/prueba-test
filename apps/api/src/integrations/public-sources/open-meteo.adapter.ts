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
import {
  buildDeterministicBatchFromDataset,
  buildVerifiedSeedsFromSeries,
  roundTo,
  type QuantitativeDatasetInput,
  type QuantitativeSeriesRow,
} from '../quantitative-engine/quantitative-math.engine.js';
import { TtlResponseCache } from './http-cache-retry.util.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface OpenMeteoCity {
  name: string;
  latitude: number;
  longitude: number;
}

interface OpenMeteoMetric {
  param: string;
  titlePrefix: string;
  contextIntro: string;
  valueColumn: string;
  unit: string;
  decimals: number;
}

interface OpenMeteoDailyResponse {
  daily?: {
    time?: string[];
    [key: string]: unknown;
  };
}

const COLOMBIAN_ENGINEERING_HUBS: OpenMeteoCity[] = [
  { name: 'Bogotá', latitude: 4.711, longitude: -74.0721 },
  { name: 'Medellín', latitude: 6.2442, longitude: -75.5812 },
  { name: 'Cali', latitude: 3.4516, longitude: -76.532 },
  { name: 'Barranquilla', latitude: 10.9685, longitude: -74.7813 },
  { name: 'Bucaramanga', latitude: 7.1193, longitude: -73.1227 },
  { name: 'Cartagena', latitude: 10.391, longitude: -75.4794 },
];

const ENGINEERING_DAILY_METRICS: OpenMeteoMetric[] = [
  {
    param: 'shortwave_radiation_sum',
    titlePrefix: 'Radiación solar diaria en',
    contextIntro:
      'Para dimensionar paneles fotovoltaicos, una estación meteorológica registró la radiación solar diaria acumulada (en MJ/m²) durante los últimos días.',
    valueColumn: 'Radiación solar',
    unit: 'MJ/m²',
    decimals: 1,
  },
  {
    param: 'wind_speed_10m_max',
    titlePrefix: 'Velocidad máxima diaria del viento en',
    contextIntro:
      'Para evaluar aprovechamiento eólico y cargas estructurales, se registró la velocidad máxima diaria del viento a 10 m de altura (en km/h).',
    valueColumn: 'Viento máximo',
    unit: 'km/h',
    decimals: 1,
  },
  {
    param: 'temperature_2m_max',
    titlePrefix: 'Temperatura máxima diaria en',
    contextIntro:
      'Para análisis térmico y demanda de refrigeración en edificaciones, se consolidó la temperatura máxima diaria registrada (en °C).',
    valueColumn: 'Temperatura máx.',
    unit: '°C',
    decimals: 1,
  },
];

/**
 * Adaptador de Capa 1 para Open-Meteo (`api.open-meteo.com/v1`, CC BY 4.0, sin API Key).
 * Suministra series diarias **en tiempo real** (últimos 5 días) orientadas a contextos
 * de ingeniería energética, ambiental, civil y térmica en Colombia.
 */
const OPEN_METEO_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora

@Injectable()
export class OpenMeteoSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'openmeteo' as const;
  private readonly logger = new Logger(OpenMeteoSourceAdapter.name);
  private readonly seriesCache = new TtlResponseCache<QuantitativeSeriesRow[]>(
    OPEN_METEO_CACHE_TTL_MS,
    36,
  );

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
    const baseUrl =
      this.configService.get<string>('OPENMETEO_BASE_URL') ?? 'https://api.open-meteo.com/v1';
    const targetDatasets = Math.min(Math.max(count, 1), 2);
    const MAX_FAILED_ATTEMPTS = 2;
    let failedAttempts = 0;

    // Construye y baraja las 18 combinaciones ciudad × métrica para alta variedad.
    const combinations = COLOMBIAN_ENGINEERING_HUBS.flatMap((city) =>
      ENGINEERING_DAILY_METRICS.map((metric) => ({ city, metric })),
    ).sort(() => Math.random() - 0.5);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];

    for (const { city, metric } of combinations) {
      if (stimuli.length >= targetDatasets || failedAttempts >= MAX_FAILED_ATTEMPTS) {
        break;
      }

      const apiUrl =
        `${baseUrl.replace(/\/$/, '')}/forecast` +
        `?latitude=${city.latitude}&longitude=${city.longitude}` +
        `&daily=${encodeURIComponent(metric.param)}` +
        `&past_days=5&forecast_days=1&timezone=America%2FBogota`;

      const rows = await this.fetchDailyRows(`${city.name}:${metric.param}`, apiUrl, metric);
      if (rows.length < 4) {
        failedAttempts += 1;
        continue;
      }

      const firstDate = rows[0]!.label;
      const lastDate = rows[rows.length - 1]!.label;
      const fullTitle = `${metric.titlePrefix} ${city.name} (${firstDate} a ${lastDate})`;
      if (isTitleRepeated(fullTitle, context?.previousStimulusTitles ?? [])) {
        continue;
      }
      const dataset: QuantitativeDatasetInput = {
        title: fullTitle,
        contextIntro: metric.contextIntro,
        labelColumn: 'Fecha',
        valueColumn: metric.valueColumn,
        unit: metric.unit,
        rows,
        sourceCitation: `Open-Meteo Weather API — ${city.name}, Colombia (${firstDate} a ${lastDate}).`,
        sourceUrl: 'https://open-meteo.com/',
        license: 'CC BY 4.0',
        sourceTag: 'openmeteo',
        valueDecimals: metric.decimals,
      };

      if (resources.length === 0) {
        resources.push({
          title: 'Open-Meteo — Datos Meteorológicos y Energéticos en Tiempo Real',
          resourceType: 'reading',
          url: 'https://open-meteo.com/',
          authorOrSource: 'Open-Meteo Open Data',
          license: 'CC BY 4.0',
          summary:
            'API abierta de radiación solar, viento y temperatura ideal para problemas de ingeniería ambiental, civil y energética.',
          isOfficial: true,
        });
      }

      const seeds = buildVerifiedSeedsFromSeries(dataset, { randomizeVariant: true });
      if (seeds.length === 0) {
        continue;
      }

      if (moduleSlug === 'razonamiento-cuantitativo' && this.aiGenerator.isConfigured()) {
        try {
          const generated = await this.aiGenerator.generateQuantitativeQuestions(
            dataset,
            seeds,
            3,
            context,
          );
          const filtered = filterNovelQuestions(generated.questions, [generated.stimulus], context);
          stimuli.push(...filtered.stimuli);
          questions.push(...filtered.questions);
          this.logger.log(
            `Open-Meteo ${city.name}/${metric.param}: ${generated.aiAcceptedCount} AI-verified, ${generated.tsFallbackCount} TS-fallback (${generated.provider}).`,
          );
          continue;
        } catch (err) {
          this.logger.warn(
            `AI enrichment failed for Open-Meteo ${city.name}/${metric.param}, using deterministic TS math: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const deterministic = buildDeterministicBatchFromDataset(dataset, 3, true);
      const filteredDet = filterNovelQuestions(
        deterministic.questions,
        [deterministic.stimulus],
        context,
      );
      stimuli.push(...filteredDet.stimuli);
      questions.push(...filteredDet.questions);
    }

    return {
      source: this.sourceName,
      stimuli,
      questions,
      resources,
    };
  }

  private async fetchDailyRows(
    cacheKey: string,
    apiUrl: string,
    metric: OpenMeteoMetric,
  ): Promise<QuantitativeSeriesRow[]> {
    const cached = this.seriesCache.getFresh(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const response = await fetch(apiUrl, {
        headers: { 'User-Agent': 'SaberProSimulator/1.0' },
        signal: AbortSignal.timeout(6_000),
      });

      if (!response.ok) {
        this.logger.warn(`Open-Meteo HTTP ${response.status} for metric ${metric.param}`);
        return this.seriesCache.getStale(cacheKey) ?? [];
      }

      const payload = (await response.json()) as OpenMeteoDailyResponse;
      const dates = payload.daily?.time;
      const rawValues = payload.daily?.[metric.param];
      if (!Array.isArray(dates) || !Array.isArray(rawValues)) {
        return this.seriesCache.getStale(cacheKey) ?? [];
      }

      const rows: QuantitativeSeriesRow[] = [];
      const limit = Math.min(dates.length, rawValues.length);
      for (let i = 0; i < limit; i++) {
        const date = dates[i];
        const value = rawValues[i];
        if (
          typeof date === 'string' &&
          typeof value === 'number' &&
          Number.isFinite(value) &&
          value > 0
        ) {
          rows.push({
            // Muestra formato compacto MM-DD para tablas limpias en pantalla.
            label: date.length >= 10 ? date.slice(5, 10) : date,
            value: roundTo(value, metric.decimals),
          });
        }
      }

      const recent = rows.slice(-5);
      if (recent.length > 0) {
        this.seriesCache.set(cacheKey, recent);
      }
      return recent;
    } catch (err) {
      this.logger.warn(
        `Open-Meteo request failed for ${metric.param}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return this.seriesCache.getStale(cacheKey) ?? [];
    }
  }
}
