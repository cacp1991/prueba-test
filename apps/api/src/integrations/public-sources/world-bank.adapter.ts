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

interface WorldBankCountry {
  code: string;
  name: string;
}

/**
 * Países de Latinoamérica comparables en contextos de ingeniería, energía y macroeconomía.
 */
const WORLD_BANK_COUNTRIES: WorldBankCountry[] = [
  { code: 'COL', name: 'Colombia' },
  { code: 'MEX', name: 'México' },
  { code: 'CHL', name: 'Chile' },
  { code: 'PER', name: 'Perú' },
  { code: 'BRA', name: 'Brasil' },
];

/**
 * Catálogo curado de indicadores oficiales del Banco Mundial (acceso abierto CC BY 4.0).
 * Se consultan con `mrnev=5` para traer siempre los 5 años publicados más recientes.
 */
const WORLD_BANK_INDICATORS: WorldBankIndicatorSpec[] = [
  {
    code: 'SP.POP.TOTL',
    title: 'Población total de',
    contextIntro:
      'La siguiente tabla presenta la evolución reciente de la población total (en millones de habitantes) reportada por el Banco Mundial.',
    valueColumn: 'Población',
    unit: 'millones',
    divisor: 1_000_000,
    decimals: 2,
  },
  {
    code: 'NY.GDP.PCAP.CD',
    title: 'PIB per cápita (USD corrientes) en',
    contextIntro:
      'El Banco Mundial publica la serie anual del Producto Interno Bruto (PIB) per cápita expresado en dólares corrientes.',
    valueColumn: 'PIB per cápita',
    unit: 'USD',
    divisor: 1,
    decimals: 0,
  },
  {
    code: 'IT.NET.USER.ZS',
    title: 'Usuarios de internet (% población) en',
    contextIntro:
      'La tabla muestra el porcentaje estimado de la población con acceso a internet según indicadores recientes del Banco Mundial.',
    valueColumn: 'Usuarios de internet',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'EG.ELC.ACCS.ZS',
    title: 'Acceso a energía eléctrica (% población) en',
    contextIntro:
      'Los siguientes datos abiertos del Banco Mundial reflejan la cobertura de energía eléctrica en los años más recientes reportados.',
    valueColumn: 'Cobertura eléctrica',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'EG.FEC.RNEW.ZS',
    title: 'Consumo de energía renovable (% total) en',
    contextIntro:
      'La tabla presenta la participación de fuentes renovables en el consumo final de energía reportada por el Banco Mundial.',
    valueColumn: 'Energía renovable',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'SL.UEM.TOTL.ZS',
    title: 'Tasa de desempleo total (% población activa) en',
    contextIntro:
      'Serie histórica reciente de la tasa de desempleo total (estimación modelada OIT) recopilada por el Banco Mundial.',
    valueColumn: 'Desempleo',
    unit: '%',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'NV.IND.MANF.ZS',
    title: 'Valor agregado de la manufactura (% PIB) en',
    contextIntro:
      'Indicador industrial del Banco Mundial sobre la participación del sector manufacturero en el PIB total.',
    valueColumn: 'Manufactura',
    unit: '% PIB',
    divisor: 1,
    decimals: 1,
  },
  {
    code: 'IT.CEL.SETS.P2',
    title: 'Suscripciones móviles (por 100 hab.) en',
    contextIntro:
      'Indicador de infraestructura de telecomunicaciones publicado por el Banco Mundial sobre líneas móviles por cada 100 habitantes.',
    valueColumn: 'Líneas móviles',
    unit: 'por 100 hab.',
    divisor: 1,
    decimals: 1,
  },
];

/**
 * Adaptador de Capa 1 para la API abierta del Banco Mundial (`api.worldbank.org/v2`).
 * Descarga series reales de Colombia, calcula las respuestas exactas en TypeScript y,
 * opcionalmente, enriquece la redacción con IA (con respaldo determinista automático).
 */
const WORLD_BANK_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

@Injectable()
export class WorldBankSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'worldbank' as const;
  private readonly logger = new Logger(WorldBankSourceAdapter.name);
  private readonly indicatorCache = new TtlResponseCache<QuantitativeSeriesRow[]>(
    WORLD_BANK_CACHE_TTL_MS,
    60,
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
      this.configService.get<string>('WORLDBANK_BASE_URL') ?? 'https://api.worldbank.org/v2';
    const targetDatasets = Math.min(Math.max(count, 1), 3);
    const combinations = WORLD_BANK_COUNTRIES.flatMap((country) =>
      WORLD_BANK_INDICATORS.map((spec) => ({ country, spec })),
    ).sort(() => Math.random() - 0.5);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [];
    // Corta rápido si Banco Mundial está lento o caído para no bloquear la creación del examen.
    const MAX_FAILED_ATTEMPTS = 2;
    let failedAttempts = 0;

    for (const { country, spec } of combinations) {
      if (stimuli.length >= targetDatasets || failedAttempts >= MAX_FAILED_ATTEMPTS) {
        break;
      }

      const indicatorUrl = `https://data.worldbank.org/indicator/${spec.code}?locations=${country.code.slice(0, 2)}`;
      // `mrnev=5` solicita siempre los 5 valores más recientes publicados (sin años fijos viejos).
      const apiUrl = `${baseUrl.replace(/\/$/, '')}/country/${country.code}/indicator/${encodeURIComponent(spec.code)}?format=json&mrnev=5`;

      const rows = await this.fetchIndicatorRows(`${country.code}:${spec.code}`, apiUrl, spec);
      if (rows.length < 4) {
        failedAttempts += 1;
        continue;
      }

      const firstYear = rows[0]!.label;
      const lastYear = rows[rows.length - 1]!.label;
      const fullTitle = `${spec.title} ${country.name} (${firstYear}–${lastYear})`;
      if (isTitleRepeated(fullTitle, context?.previousStimulusTitles ?? [])) {
        continue;
      }
      const dataset: QuantitativeDatasetInput = {
        title: fullTitle,
        contextIntro: spec.contextIntro,
        labelColumn: 'Año',
        valueColumn: spec.valueColumn,
        unit: spec.unit,
        rows,
        sourceCitation: `Banco Mundial — Indicador ${spec.code} (${country.name}, ${firstYear}–${lastYear}).`,
        sourceUrl: indicatorUrl,
        license: 'CC BY 4.0',
        sourceTag: 'worldbank',
        valueDecimals: spec.decimals,
      };

      resources.push({
        title: `${spec.title} ${country.name} — Banco Mundial`,
        resourceType: 'reading',
        url: indicatorUrl,
        authorOrSource: 'Banco Mundial Open Data',
        license: 'CC BY 4.0',
        summary: `Serie estadística oficial de ${country.name} (${spec.code}) con los años más recientes publicados.`,
        isOfficial: true,
      });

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
            `WorldBank ${country.code}/${spec.code}: ${generated.aiAcceptedCount} AI-verified, ${generated.tsFallbackCount} TS-fallback (${generated.provider}).`,
          );
          continue;
        } catch (err) {
          this.logger.warn(
            `AI enrichment failed for WorldBank ${country.code}/${spec.code}, using deterministic TS math: ${err instanceof Error ? err.message : String(err)}`,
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

  private async fetchIndicatorRows(
    cacheKey: string,
    apiUrl: string,
    spec: WorldBankIndicatorSpec,
  ): Promise<QuantitativeSeriesRow[]> {
    const cached = this.indicatorCache.getFresh(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      const response = await fetch(apiUrl, {
        headers: { 'User-Agent': 'SaberProSimulator/1.0' },
        signal: AbortSignal.timeout(6_000),
      });

      if (!response.ok) {
        this.logger.warn(`WorldBank HTTP ${response.status} for indicator ${spec.code}`);
        return this.indicatorCache.getStale(cacheKey) ?? [];
      }

      // La API v2 del Banco Mundial responde una tupla JSON: [metadata, registros[]].
      const payload: unknown = await response.json();
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
        return this.indicatorCache.getStale(cacheKey) ?? [];
      }

      const rawRows = payload[1] as WorldBankRow[];
      const rows = rawRows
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

      if (rows.length > 0) {
        this.indicatorCache.set(cacheKey, rows);
      }
      return rows;
    } catch (err) {
      this.logger.warn(
        `WorldBank request failed for ${spec.code}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return this.indicatorCache.getStale(cacheKey) ?? [];
    }
  }
}
