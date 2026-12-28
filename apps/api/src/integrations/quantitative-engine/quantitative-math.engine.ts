import { createHash } from 'node:crypto';
import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { Decimal } from 'decimal.js';
import { evaluate } from 'mathjs';
import {
  linearRegression,
  linearRegressionLine,
  mean,
  median,
  standardDeviation,
} from 'simple-statistics';

/**
 * Nombres exactos de competencias de Razonamiento Cuantitativo en Supabase (`public.competencies`).
 * Deben mantenerse idénticos a `supabase/seed.sql` para que el adaptador de ingesta asocie
 * correctamente cada `competency_id`.
 */
export const RAZONAMIENTO_CUANTITATIVO_COMPETENCIES = [
  'Interpretación y representación',
  'Formulación y ejecución',
  'Argumentación cuantitativa',
] as const;

export type QuantitativeCompetency = (typeof RAZONAMIENTO_CUANTITATIVO_COMPETENCIES)[number];

/** Fila individual de una serie numérica (período/categoría y valor ya escalado). */
export interface QuantitativeSeriesRow {
  label: string;
  value: number;
}

/** Conjunto de datos normalizado proveniente de Banco Mundial, datos.gov.co o generador TS. */
export interface QuantitativeDatasetInput {
  title: string;
  contextIntro: string;
  labelColumn: string;
  valueColumn: string;
  unit: string;
  rows: QuantitativeSeriesRow[];
  sourceCitation: string;
  sourceUrl?: string;
  license: string;
  sourceTag: 'worldbank' | 'datosgov' | 'openmeteo' | 'parametric';
  /** Número de decimales recomendados al mostrar los valores de la tabla (por defecto 1). */
  valueDecimals?: number;
}

/** Opción de respuesta verificada matemáticamente en TypeScript. */
export interface VerifiedQuantitativeOption {
  label: 'A' | 'B' | 'C' | 'D';
  contentMarkdown: string;
  numericValue?: number;
  isCorrect: boolean;
  explanation: string;
}

/**
 * Semilla verificada de pregunta cuantitativa.
 * El motor de IA (Capa 2) únicamente puede mejorar la redacción pedagógica; la respuesta
 * correcta y los distractores numéricos se validan estrictamente contra esta semilla.
 */
export interface VerifiedQuantitativeSeed {
  seedId: string;
  competencyName: QuantitativeCompetency;
  difficulty: 'low' | 'medium' | 'high';
  expectedAnswerDisplay: string;
  /** Valor numérico exacto esperado en la opción correcta (`null` para ítems argumentativos). */
  expectedNumericValue: number | null;
  /** Tolerancia absoluta aceptada al comparar la respuesta de la IA contra el cálculo en TS. */
  tolerance: number;
  promptMarkdown: string;
  generalExplanation: string;
  studyTip: string;
  stepByStep: string[];
  options: VerifiedQuantitativeOption[];
  fingerprintSeed: string;
}

/** Resumen estadístico verificado de una serie numérica (calculado con `simple-statistics` y `Decimal`). */
export interface SeriesStatistics {
  count: number;
  total: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

const SAFE_FORMULA_PATTERN = /^[0-9a-zA-Z_+\-*/^().,\s]+$/;
const BLOCKED_FORMULA_TOKENS = /\b(constructor|prototype|__proto__|import|createUnit|evaluate|parse|simplify|derivative|format|range|matrix|ones|zeros)\b/i;

/**
 * Limpia marcadores visuales innecesarios para presentación en UI y PDF:
 * - Elimina sufijos internos como `(Serie #393)`.
 * - Desenvuelve negritas Markdown literales (`**texto**` / `__texto__`).
 */
export function sanitizeDisplayText(text: string): string {
  return text
    .replace(/\s*\(Serie\s*#\d+\)/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Redondea un número a una cantidad fija de decimales usando `Decimal` (ROUND_HALF_UP)
 * para evitar errores de coma flotante IEEE 754 (por ejemplo `1.005` -> `1.01`).
 */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}

/** Calcula una suma exacta de valores finitos mediante `Decimal`. */
function decimalSum(values: readonly number[]): Decimal {
  return values.reduce((acc, value) => acc.plus(value), new Decimal(0));
}

/** Calcula `(parte / base) * 100` con precisión decimal exacta. */
function decimalPercentage(part: number | Decimal, base: number | Decimal): number {
  const baseDec = base instanceof Decimal ? base : new Decimal(base);
  if (baseDec.isZero()) return 0;
  const partDec = part instanceof Decimal ? part : new Decimal(part);
  return partDec.dividedBy(baseDec).times(100).toNumber();
}

/**
 * Calcula estadísticas descriptivas clave de una serie usando `simple-statistics`
 * y redondeo exacto con `decimal.js`.
 */
export function computeSeriesStatistics(values: readonly number[]): SeriesStatistics {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return { count: 0, total: 0, mean: 0, median: 0, stdDev: 0, min: 0, max: 0 };
  }

  return {
    count: clean.length,
    total: roundTo(decimalSum(clean).toNumber(), 2),
    mean: roundTo(mean(clean), 2),
    median: roundTo(median(clean), 2),
    stdDev: roundTo(clean.length >= 2 ? standardDeviation(clean) : 0, 2),
    min: roundTo(Math.min(...clean), 2),
    max: roundTo(Math.max(...clean), 2),
  };
}

/**
 * Proyecta el siguiente punto de una serie equiespaciada mediante regresión lineal simple
 * (`simple-statistics`). Retorna `null` cuando hay menos de 2 datos válidos.
 */
export function projectNextLinearValue(
  values: readonly number[],
  decimals: number = 1,
): number | null {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) return null;

  const pairs: [number, number][] = clean.map((y, index) => [index, y]);
  const regression = linearRegression(pairs);
  const predict = linearRegressionLine(regression);
  const next = predict(clean.length);
  return Number.isFinite(next) ? roundTo(next, decimals) : null;
}

/**
 * Evalúa una fórmula matemática parametrizada con `mathjs` bajo una lista blanca estricta.
 * Diseñada para validar plantillas de cálculo cuantitativo y financiero en TypeScript;
 * retorna `null` ante sintaxis inválida, tokens no permitidos o resultados no finitos.
 */
export function evaluateVerifiedFormula(
  expression: string,
  scope: Record<string, number> = {},
): number | null {
  const trimmed = expression.trim();
  if (!trimmed || trimmed.length > 160) return null;
  if (!SAFE_FORMULA_PATTERN.test(trimmed) || BLOCKED_FORMULA_TOKENS.test(trimmed)) {
    return null;
  }

  try {
    const raw: unknown = evaluate(trimmed, scope);
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

/**
 * Formatea un número al estilo colombiano/español: punto para miles y coma para decimales.
 * Ejemplos: `1250.5` -> `"1.250,5"`, `43.2` -> `"43,2"`.
 */
export function formatSpanishNumber(value: number, decimals: number = 1): string {
  const rounded = roundTo(value, decimals);
  const safeValue = Object.is(rounded, -0) ? 0 : rounded;
  const fixed = Math.abs(safeValue).toFixed(decimals);
  const [rawInt = '0', rawDec] = fixed.split('.');
  const formattedInt = rawInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = safeValue < 0 ? '−' : '';

  if (decimals <= 0 || !rawDec) {
    return `${sign}${formattedInt}`;
  }
  return `${sign}${formattedInt},${rawDec}`;
}

/**
 * Extrae y convierte el primer token numérico de un texto (español o inglés).
 * Soporta porcentajes (`43,2 %`, `-12.5%`), moneda (`$4.800.000`), miles con punto
 * (`1.250.000`), decimales con coma (`1.250,5`) y fracciones simples (`1/6`).
 * Retorna `null` cuando el texto no contiene un valor numérico interpretable.
 */
export function parseNumericToken(text: string): number | null {
  if (!text) return null;

  // Normaliza signo menos tipográfico (U+2212) a guion ASCII para el regex.
  const normalized = text.replace(/\u2212/g, '-').trim();

  // Primero intenta detectar fracciones simples como "1/6" o "3 / 4".
  const fractionMatch = normalized.match(/(-?\d+)\s*\/\s*(\d+)/);
  if (fractionMatch?.[1] && fractionMatch[2]) {
    const numerator = Number(fractionMatch[1]);
    const denominator = Number(fractionMatch[2]);
    if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0) {
      return numerator / denominator;
    }
  }

  // Busca el primer número con posibles separadores de miles/decimales.
  const tokenMatch = normalized.match(/-?\d+(?:[.,]\d+)*/);
  if (!tokenMatch?.[0]) return null;

  const token = tokenMatch[0];
  const hasComma = token.includes(',');
  const hasDot = token.includes('.');

  let canonical: string;
  if (hasComma && hasDot) {
    // El último separador presente define la parte decimal; el otro corresponde a miles.
    const lastComma = token.lastIndexOf(',');
    const lastDot = token.lastIndexOf('.');
    if (lastComma > lastDot) {
      canonical = token.replace(/\./g, '').replace(',', '.');
    } else {
      canonical = token.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaCount = (token.match(/,/g) ?? []).length;
    if (commaCount > 1) {
      canonical = token.replace(/,/g, '');
    } else {
      // En español una sola coma indica separador decimal (ej. "43,2" o "0,125").
      canonical = token.replace(',', '.');
    }
  } else if (hasDot) {
    const dotCount = (token.match(/\./g) ?? []).length;
    if (dotCount > 1) {
      canonical = token.replace(/\./g, '');
    } else if (/^-?[1-9]\d{0,2}\.\d{3}$/.test(token)) {
      // Formato colombiano típico de miles (ej. "1.250" o "12.500").
      canonical = token.replace('.', '');
    } else {
      canonical = token;
    }
  } else {
    canonical = token;
  }

  const parsed = Number(canonical);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Compara dos valores numéricos dentro de una tolerancia absoluta dada. */
export function numbersMatch(actual: number, expected: number, tolerance: number = 0.2): boolean {
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
  return Math.abs(actual - expected) <= tolerance;
}

/**
 * Renderiza el contexto y la tabla en formato Markdown compatible con
 * `parseStimulusBlocks` del frontend (`apps/web/src/app/shared/utils/stimulus-blocks.util.ts`).
 */
export function buildMarkdownTable(dataset: QuantitativeDatasetInput): string {
  const decimals = dataset.valueDecimals ?? inferDecimals(dataset.rows);
  const unitSuffix = dataset.unit ? ` (${dataset.unit})` : '';
  const headerLine = `| ${dataset.labelColumn} | ${dataset.valueColumn}${unitSuffix} |`;
  const separatorLine = '| --- | --- |';
  const bodyLines = dataset.rows.map(
    (row) => `| ${row.label} | ${formatSpanishNumber(row.value, decimals)} |`,
  );

  return [dataset.contextIntro.trim(), '', headerLine, separatorLine, ...bodyLines].join('\n');
}

function inferDecimals(rows: QuantitativeSeriesRow[]): number {
  const hasFractional = rows.some((row) => Math.abs(row.value - Math.round(row.value)) > 0.001);
  return hasFractional ? 1 : 0;
}

function formatUnit(unit: string): string {
  return unit ? ` ${unit}` : '';
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  return median(values);
}

/**
 * Garantiza que los 3 distractores numéricos sean estrictamente distintos entre sí y
 * estén separados del valor correcto por al menos `minGap` para evitar ambigüedad.
 */
function buildUniqueDistractors(
  correctValue: number,
  candidates: Array<{ value: number; explanation: string }>,
  fallbackStep: number,
  minGap: number = 1.0,
): Array<{ value: number; explanation: string }> {
  const accepted: Array<{ value: number; explanation: string }> = [];
  const usedValues: number[] = [correctValue];

  const isUnique = (val: number): boolean =>
    Number.isFinite(val) && usedValues.every((existing) => Math.abs(existing - val) >= minGap);

  for (const cand of candidates) {
    const rounded = roundTo(cand.value, 1);
    if (isUnique(rounded)) {
      accepted.push({ value: rounded, explanation: cand.explanation });
      usedValues.push(rounded);
    }
    if (accepted.length === 3) return accepted;
  }

  // Relleno determinista si alguno de los distractores heurísticos coincidió con la correcta.
  const multipliers = [1, -1, 2, -2, 3];
  for (const m of multipliers) {
    const candidateVal = roundTo(correctValue + m * fallbackStep, 1);
    if (isUnique(candidateVal)) {
      accepted.push({
        value: candidateVal,
        explanation:
          m > 0
            ? 'Sobrestima el resultado al aplicar un factor o base de cálculo incorrecta.'
            : 'Subestima el resultado al omitir parte de los datos o redondear en exceso.',
      });
      usedValues.push(candidateVal);
    }
    if (accepted.length === 3) break;
  }

  return accepted;
}

/** Construye la semilla de participación porcentual (`Interpretación y representación`). */
function buildShareSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const decimals = dataset.valueDecimals ?? inferDecimals(rows);
  const totalDec = decimalSum(rows.map((r) => r.value));
  const total = totalDec.toNumber();
  const uniformShare = new Decimal(100).dividedBy(rows.length).toNumber();

  // Prioriza una fila cuya participación se aleje del reparto uniforme (100 / n).
  let targetIdx = rows.length - 1;
  let bestDelta = -1;
  for (let i = 0; i < rows.length; i++) {
    const share = decimalPercentage(rows[i]!.value, totalDec);
    const delta = Math.abs(share - uniformShare);
    if (delta > bestDelta) {
      bestDelta = delta;
      targetIdx = i;
    }
  }

  const targetRow = rows[targetIdx]!;
  const otherRow = rows[(targetIdx + 1) % rows.length]!;
  const correctShare = roundTo(decimalPercentage(targetRow.value, totalDec), 1);
  const complementDec = totalDec.minus(targetRow.value);
  const wrongComplementRatio = complementDec.greaterThan(0)
    ? decimalPercentage(targetRow.value, complementDec)
    : uniformShare;
  const otherShare = decimalPercentage(otherRow.value, totalDec);

  const distractors = buildUniqueDistractors(
    correctShare,
    [
      {
        value: wrongComplementRatio,
        explanation:
          'Divide el valor entre la suma de las demás filas en lugar de dividirlo entre el total general.',
      },
      {
        value: uniformShare,
        explanation: `Asume erróneamente un reparto uniforme (100 % / ${rows.length} filas) ignorando los valores reales.`,
      },
      {
        value: otherShare,
        explanation: `Corresponde a la participación de "${otherRow.label}" y no a la de "${targetRow.label}".`,
      },
    ],
    4.5,
  );

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: `${formatSpanishNumber(correctShare, 1)} %`,
      numericValue: correctShare,
      isCorrect: true,
      explanation: `Correcta: (${formatSpanishNumber(targetRow.value, decimals)} / ${formatSpanishNumber(total, decimals)}) × 100 ≈ ${formatSpanishNumber(correctShare, 1)} %.`,
    },
    ...distractors.map((d, idx) => ({
      label: OPTION_LABELS[idx + 1]!,
      contentMarkdown: `${formatSpanishNumber(d.value, 1)} %`,
      numericValue: d.value,
      isCorrect: false,
      explanation: d.explanation,
    })),
  ];

  const totalFmt = formatSpanishNumber(total, decimals);
  const targetFmt = formatSpanishNumber(targetRow.value, decimals);
  const ansFmt = `${formatSpanishNumber(correctShare, 1)} %`;

  return {
    seedId: 'seed-share',
    competencyName: 'Interpretación y representación',
    difficulty: 'low',
    expectedAnswerDisplay: ansFmt,
    expectedNumericValue: correctShare,
    tolerance: 0.2,
    promptMarkdown: `De acuerdo con la tabla "${dataset.title}", ¿qué porcentaje aproximado representa el registro ${targetRow.label} (${targetFmt}${formatUnit(dataset.unit)}) respecto a la suma total de la tabla?`,
    generalExplanation: `La suma total de los ${rows.length} registros es ${totalFmt}${formatUnit(dataset.unit)}. Al dividir ${targetFmt} entre ${totalFmt} y multiplicar por 100 se obtiene aproximadamente ${ansFmt}.`,
    studyTip:
      'Para hallar una participación porcentual, suma primero toda la columna de referencia y divide la parte entre el total.',
    stepByStep: [
      `Sumar los ${rows.length} valores de la tabla: total = ${totalFmt}${formatUnit(dataset.unit)}.`,
      `Dividir el registro "${targetRow.label}" (${targetFmt}) entre el total (${totalFmt}).`,
      `Multiplicar el cociente por 100 y redondear a 1 decimal: ${ansFmt}.`,
    ],
    options,
    fingerprintSeed: `share-${targetRow.label}-${correctShare}`,
  };
}

/** Construye la semilla de variación porcentual o promedio (`Formulación y ejecución`). */
function buildChangeOrAverageSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const decimals = dataset.valueDecimals ?? inferDecimals(rows);
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;

  // Si la primera fila es positiva y distinta de la última, evalúa variación porcentual exacta.
  if (first.value > 0 && Math.abs(last.value - first.value) >= 0.01) {
    const absDiffDec = new Decimal(last.value).minus(first.value);
    const absDiff = absDiffDec.toNumber();
    const pctChange = roundTo(decimalPercentage(absDiffDec, first.value), 1);
    const wrongBaseLast = roundTo(decimalPercentage(absDiffDec, last.value), 1);
    const wrongFactor = roundTo(decimalPercentage(last.value, first.value), 1);
    const signLabel = pctChange >= 0 ? 'aumento' : 'disminución';
    const ansFmt = `${formatSpanishNumber(pctChange, 1)} %`;

    const distractors = buildUniqueDistractors(
      pctChange,
      [
        {
          value: wrongBaseLast,
          explanation: `Usa erróneamente el valor de "${last.label}" como base en vez del valor inicial "${first.label}".`,
        },
        {
          value: wrongFactor,
          explanation: `Corresponde a la relación total (${last.label} / ${first.label}) × 100 sin restar el 100 % inicial.`,
        },
        {
          value: pctChange >= 0 ? pctChange + 12.5 : pctChange - 12.5,
          explanation: 'Aplica una estimación inexacta sin calcular el cociente exacto respecto a la base.',
        },
      ],
      6.0,
    );

    const options: VerifiedQuantitativeOption[] = [
      {
        label: 'A',
        contentMarkdown: `${ansFmt}`,
        numericValue: pctChange,
        isCorrect: true,
        explanation: `Correcta: ((${formatSpanishNumber(last.value, decimals)} − ${formatSpanishNumber(first.value, decimals)}) / ${formatSpanishNumber(first.value, decimals)}) × 100 ≈ ${ansFmt}.`,
      },
      ...distractors.map((d, idx) => ({
        label: OPTION_LABELS[idx + 1]!,
        contentMarkdown: `${formatSpanishNumber(d.value, 1)} %`,
        numericValue: d.value,
        isCorrect: false,
        explanation: d.explanation,
      })),
    ];

    return {
      seedId: 'seed-pct-change',
      competencyName: 'Formulación y ejecución',
      difficulty: 'medium',
      expectedAnswerDisplay: ansFmt,
      expectedNumericValue: pctChange,
      tolerance: 0.2,
      promptMarkdown: `Al comparar el registro ${first.label} con el registro ${last.label} en la tabla "${dataset.title}", ¿cuál es la variación porcentual (${signLabel}) con respecto a ${first.label}?`,
      generalExplanation: `Variación porcentual = ((${formatSpanishNumber(last.value, decimals)} − ${formatSpanishNumber(first.value, decimals)}) / ${formatSpanishNumber(first.value, decimals)}) × 100 = (${formatSpanishNumber(absDiff, decimals)} / ${formatSpanishNumber(first.value, decimals)}) × 100 ≈ ${ansFmt}.`,
      studyTip:
        'En variaciones porcentuales divide siempre la diferencia (Final − Inicial) entre el valor inicial de referencia.',
      stepByStep: [
        `Calcular la diferencia absoluta: ${formatSpanishNumber(last.value, decimals)} − ${formatSpanishNumber(first.value, decimals)} = ${formatSpanishNumber(absDiff, decimals)}.`,
        `Dividir entre el valor base "${first.label}" (${formatSpanishNumber(first.value, decimals)}).`,
        `Multiplicar por 100 para expresar en porcentaje: ${ansFmt}.`,
      ],
      options,
      fingerprintSeed: `pct-${first.label}-${last.label}-${pctChange}`,
    };
  }

  // Respaldo: promedio aritmético exacto cuando la serie es constante o arranca en 0.
  const total = rows.reduce((acc, r) => acc + r.value, 0);
  const avg = roundTo(total / rows.length, 1);
  const median = roundTo(computeMedian(rows.map((r) => r.value)), 1);
  const minVal = Math.min(...rows.map((r) => r.value));
  const maxVal = Math.max(...rows.map((r) => r.value));
  const midRange = roundTo((minVal + maxVal) / 2, 1);
  const ansFmt = `${formatSpanishNumber(avg, 1)}${formatUnit(dataset.unit)}`;

  const distractors = buildUniqueDistractors(
    avg,
    [
      {
        value: median,
        explanation: 'Corresponde a la mediana de los datos ordenados, no al promedio aritmético.',
      },
      {
        value: midRange,
        explanation: 'Promedia únicamente el valor mínimo y el máximo ignorando los demás registros.',
      },
      {
        value: avg + Math.max(2, roundTo(avg * 0.15, 1)),
        explanation: 'Sobrestima el cociente al dividir la suma total entre un número menor de registros.',
      },
    ],
    Math.max(2, roundTo(Math.abs(avg) * 0.1, 1)),
  );

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: ansFmt,
      numericValue: avg,
      isCorrect: true,
      explanation: `Correcta: ${formatSpanishNumber(total, decimals)} / ${rows.length} ≈ ${ansFmt}.`,
    },
    ...distractors.map((d, idx) => ({
      label: OPTION_LABELS[idx + 1]!,
      contentMarkdown: `${formatSpanishNumber(d.value, 1)}${formatUnit(dataset.unit)}`,
      numericValue: d.value,
      isCorrect: false,
      explanation: d.explanation,
    })),
  ];

  return {
    seedId: 'seed-pct-change',
    competencyName: 'Formulación y ejecución',
    difficulty: 'medium',
    expectedAnswerDisplay: ansFmt,
    expectedNumericValue: avg,
    tolerance: 0.2,
    promptMarkdown: `¿Cuál es el promedio aritmético de ${dataset.valueColumn} considerando todos los registros de la tabla "${dataset.title}"?`,
    generalExplanation: `Promedio = Suma total / Número de registros = ${formatSpanishNumber(total, decimals)} / ${rows.length} ≈ ${ansFmt}.`,
    studyTip: 'No confundas el promedio aritmético con la mediana ni con el punto medio (mín + máx) / 2.',
    stepByStep: [
      `Sumar los ${rows.length} valores: ${formatSpanishNumber(total, decimals)}.`,
      `Dividir entre ${rows.length} registros: ${ansFmt}.`,
    ],
    options,
    fingerprintSeed: `avg-${rows.length}-${avg}`,
  };
}

/** Construye la semilla evaluativa (`Argumentación cuantitativa`). */
function buildArgumentationSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const decimals = dataset.valueDecimals ?? inferDecimals(rows);
  const consecutiveRates: Array<{ from: string; to: string; diff: number; rate: number | null }> = [];

  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const curr = rows[i]!;
    const diffDec = new Decimal(curr.value).minus(prev.value);
    const diff = roundTo(diffDec.toNumber(), decimals);
    const rate = prev.value > 0 ? roundTo(decimalPercentage(diffDec, prev.value), 2) : null;
    consecutiveRates.push({ from: prev.label, to: curr.label, diff, rate });
  }

  const validRates = consecutiveRates
    .map((r) => r.rate)
    .filter((r): r is number => r !== null);

  const ratesAreConstant =
    validRates.length >= 2 && validRates.every((rate) => Math.abs(rate - validRates[0]!) <= 0.1);

  const ratesSummary = consecutiveRates
    .map((r) =>
      r.rate !== null
        ? `${r.from}→${r.to}: ${formatSpanishNumber(r.rate, 2)} %`
        : `${r.from}→${r.to}: sin base positiva`,
    )
    .join('; ');

  const diffValues = consecutiveRates.map((r) => r.diff);
  const diffsAreEqual =
    diffValues.length >= 2 && diffValues.every((d) => Math.abs(d - diffValues[0]!) <= 0.01);

  // Construye una afirmación verificable por contraste de tasas porcentuales consecutivas.
  const claim = 'Un analista afirma que entre todas las filas consecutivas de la tabla el valor varió a la misma tasa porcentual.';
  const correctContent = ratesAreConstant
    ? 'Verdadera, porque las tasas porcentuales consecutivas coinciden dentro del margen de redondeo.'
    : 'Falsa, porque las tasas porcentuales entre filas consecutivas no son iguales.';

  const wrongOpposite = ratesAreConstant
    ? 'Falsa, porque los valores absolutos nunca se repiten entre filas consecutivas.'
    : 'Verdadera, porque basta con calcular la diferencia entre la primera y la última fila.';

  const wrongMetric = diffsAreEqual
    ? 'Verdadera, porque una misma diferencia absoluta garantiza siempre una misma tasa porcentual.'
    : 'Verdadera, porque la tendencia general tiene un comportamiento completamente lineal.';

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: correctContent,
      isCorrect: true,
      explanation: `Correcta: al evaluar cada intervalo se obtienen las siguientes tasas: ${ratesSummary}.`,
    },
    {
      label: 'B',
      contentMarkdown: wrongOpposite,
      isCorrect: false,
      explanation:
        'Para validar constancia porcentual hay que calcular cada variación respecto a su propia fila anterior.',
    },
    {
      label: 'C',
      contentMarkdown: wrongMetric,
      isCorrect: false,
      explanation:
        'Confunde variación absoluta o tendencia global con una tasa porcentual constante sobre bases distintas.',
    },
    {
      label: 'D',
      contentMarkdown: 'Indeterminable, porque los datos de la tabla no permiten calcular razones de cambio.',
      isCorrect: false,
      explanation: `Los ${rows.length} valores registrados sí permiten calcular exactamente cada tasa consecutiva.`,
    },
  ];

  return {
    seedId: 'seed-rate-argument',
    competencyName: 'Argumentación cuantitativa',
    difficulty: 'high',
    expectedAnswerDisplay: correctContent,
    expectedNumericValue: null,
    tolerance: 0,
    promptMarkdown: `${claim} Con base en "${dataset.title}", esta afirmación es:`,
    generalExplanation: `Al calcular cada variación porcentual consecutiva ((valor actual − anterior) / anterior × 100) se obtiene: ${ratesSummary}. Por lo tanto, la afirmación es ${ratesAreConstant ? 'verdadera' : 'falsa'}.`,
    studyTip:
      'Nunca asumas que una serie varía a tasa porcentual constante solo por observar cambios parecidos; comprueba al menos dos intervalos.',
    stepByStep: consecutiveRates.map((r) =>
      r.rate !== null
        ? `Intervalo ${r.from} → ${r.to}: diferencia = ${formatSpanishNumber(r.diff, decimals)}, tasa = ${formatSpanishNumber(r.rate, 2)} %.`
        : `Intervalo ${r.from} → ${r.to}: no es posible dividir entre una base cero o negativa.`,
    ),
    options,
    fingerprintSeed: `arg-rates-${ratesAreConstant ? 'const' : 'var'}-${consecutiveRates.length}`,
  };
}

/** Construye una semilla de brecha relativa entre el valor máximo y mínimo (`Interpretación y representación`). */
function buildRangeGapSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const decimals = dataset.valueDecimals ?? inferDecimals(rows);
  let minRow = rows[0]!;
  let maxRow = rows[0]!;
  for (const row of rows) {
    if (row.value < minRow.value) minRow = row;
    if (row.value > maxRow.value) maxRow = row;
  }

  if (minRow.value <= 0 || Math.abs(maxRow.value - minRow.value) < 0.01) {
    return buildShareSeed(dataset);
  }

  const gapDec = new Decimal(maxRow.value).minus(minRow.value);
  const gapPct = roundTo(decimalPercentage(gapDec, minRow.value), 1);
  const wrongBaseMax = roundTo(decimalPercentage(gapDec, maxRow.value), 1);
  const wrongRatio = roundTo(decimalPercentage(maxRow.value, minRow.value), 1);
  const ansFmt = `${formatSpanishNumber(gapPct, 1)} %`;

  const distractors = buildUniqueDistractors(
    gapPct,
    [
      {
        value: wrongBaseMax,
        explanation: `Divide la brecha entre el máximo (${maxRow.label}) en lugar de usar el mínimo (${minRow.label}) como base.`,
      },
      {
        value: wrongRatio,
        explanation: `Calcula la razón total (${maxRow.label} / ${minRow.label}) × 100 sin descontar el 100 % de referencia.`,
      },
      {
        value: gapPct + 14.5,
        explanation: 'Aproxima erróneamente la diferencia relativa sin dividir por el valor mínimo exacto.',
      },
    ],
    6.0,
  );

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: ansFmt,
      numericValue: gapPct,
      isCorrect: true,
      explanation: `Correcta: ((${formatSpanishNumber(maxRow.value, decimals)} − ${formatSpanishNumber(minRow.value, decimals)}) / ${formatSpanishNumber(minRow.value, decimals)}) × 100 ≈ ${ansFmt}.`,
    },
    ...distractors.map((d, idx) => ({
      label: OPTION_LABELS[idx + 1]!,
      contentMarkdown: `${formatSpanishNumber(d.value, 1)} %`,
      numericValue: d.value,
      isCorrect: false,
      explanation: d.explanation,
    })),
  ];

  return {
    seedId: 'seed-range-gap',
    competencyName: 'Interpretación y representación',
    difficulty: 'low',
    expectedAnswerDisplay: ansFmt,
    expectedNumericValue: gapPct,
    tolerance: 0.2,
    promptMarkdown: `En la tabla "${dataset.title}", ¿en qué porcentaje supera el valor máximo (${maxRow.label}: ${formatSpanishNumber(maxRow.value, decimals)}${formatUnit(dataset.unit)}) al valor mínimo (${minRow.label}: ${formatSpanishNumber(minRow.value, decimals)}${formatUnit(dataset.unit)})?`,
    generalExplanation: `La brecha absoluta es ${formatSpanishNumber(gapDec.toNumber(), decimals)}${formatUnit(dataset.unit)}. Al dividirla entre el valor mínimo (${formatSpanishNumber(minRow.value, decimals)}) y multiplicar por 100 se obtiene ${ansFmt}.`,
    studyTip: 'Cuando pregunten cuánto supera A a B en porcentaje, la base del denominador siempre es B.',
    stepByStep: [
      `Identificar el valor máximo (${formatSpanishNumber(maxRow.value, decimals)}) y el mínimo (${formatSpanishNumber(minRow.value, decimals)}).`,
      `Restar máximo − mínimo = ${formatSpanishNumber(gapDec.toNumber(), decimals)}.`,
      `Dividir entre el mínimo y multiplicar por 100: ${ansFmt}.`,
    ],
    options,
    fingerprintSeed: `gap-${minRow.label}-${maxRow.label}-${gapPct}`,
  };
}

/** Construye una semilla de proyección lineal con `simple-statistics` (`Formulación y ejecución`). */
function buildLinearProjectionSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const decimals = dataset.valueDecimals ?? inferDecimals(rows);
  const values = rows.map((r) => r.value);
  const projected = projectNextLinearValue(values, 1);

  if (projected === null || projected <= 0) {
    return buildChangeOrAverageSeed(dataset);
  }

  const last = rows[rows.length - 1]!;
  const prev = rows[rows.length - 2]!;
  const lastStep = new Decimal(last.value).minus(prev.value);
  if (lastStep.isZero()) {
    return buildChangeOrAverageSeed(dataset);
  }

  const naiveRepeat = roundTo(new Decimal(last.value).plus(lastStep).toNumber(), 1);
  const stats = computeSeriesStatistics(values);
  const ansFmt = `${formatSpanishNumber(projected, 1)}${formatUnit(dataset.unit)}`;

  const distractors = buildUniqueDistractors(
    projected,
    [
      {
        value: naiveRepeat,
        explanation: 'Proyecta repitiendo únicamente la última diferencia sin ajustar la recta de tendencia sobre todos los datos.',
      },
      {
        value: stats.mean,
        explanation: 'Confunde la proyección lineal futura con el promedio histórico de la serie.',
      },
      {
        value: projected + Math.max(2, roundTo(Math.abs(projected) * 0.12, 1)),
        explanation: 'Sobrestima la pendiente lineal acumulada de la serie.',
      },
    ],
    Math.max(2, roundTo(Math.abs(projected) * 0.08, 1)),
  );

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: ansFmt,
      numericValue: projected,
      isCorrect: true,
      explanation: `Correcta: al ajustar la regresión lineal por mínimos cuadrados sobre los ${rows.length} registros se proyecta aproximadamente ${ansFmt}.`,
    },
    ...distractors.map((d, idx) => ({
      label: OPTION_LABELS[idx + 1]!,
      contentMarkdown: `${formatSpanishNumber(d.value, 1)}${formatUnit(dataset.unit)}`,
      numericValue: d.value,
      isCorrect: false,
      explanation: d.explanation,
    })),
  ];

  return {
    seedId: 'seed-linear-proj',
    competencyName: 'Formulación y ejecución',
    difficulty: 'medium',
    expectedAnswerDisplay: ansFmt,
    expectedNumericValue: projected,
    tolerance: Math.max(0.5, roundTo(Math.abs(projected) * 0.02, 2)),
    promptMarkdown: `Un ingeniero ajusta un modelo de regresión lineal simple sobre los ${rows.length} registros de "${dataset.title}" (ubicados en posiciones consecutivas 0, 1, ..., ${rows.length - 1}). ¿Cuál es el valor proyectado más cercano para la siguiente posición (${rows.length})?`,
    generalExplanation: `Usando mínimos cuadrados sobre los ${rows.length} valores (${values.map((v) => formatSpanishNumber(v, decimals)).join(', ')}), el siguiente punto estimado sobre la recta de tendencia es aproximadamente ${ansFmt}.`,
    studyTip: 'La regresión lineal considera toda la serie para estimar la pendiente, no solo el último cambio.',
    stepByStep: [
      `Asociar cada registro a un índice consecutivo x = 0, 1, ..., ${rows.length - 1}.`,
      'Calcular la pendiente y el intercepto de la recta de mínimos cuadrados.',
      `Evaluar la recta en x = ${rows.length}: ${ansFmt}.`,
    ],
    options,
    fingerprintSeed: `proj-${rows.length}-${projected}`,
  };
}

/** Construye una semilla de promedio aritmético exacto (`Formulación y ejecución`). */
function buildMeanThresholdSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const decimals = dataset.valueDecimals ?? inferDecimals(rows);
  const values = rows.map((r) => r.value);
  const stats = computeSeriesStatistics(values);
  const midRange = roundTo((stats.min + stats.max) / 2, 1);
  const ansFmt = `${formatSpanishNumber(stats.mean, 1)}${formatUnit(dataset.unit)}`;

  const distractors = buildUniqueDistractors(
    stats.mean,
    [
      {
        value: stats.median,
        explanation: 'Corresponde a la mediana de los registros ordenados, no al promedio aritmético.',
      },
      {
        value: midRange,
        explanation: 'Promedia únicamente el valor mínimo y el máximo ignorando los registros intermedios.',
      },
      {
        value: stats.mean + Math.max(2, roundTo(Math.abs(stats.mean) * 0.14, 1)),
        explanation: 'Divide erróneamente la suma total entre un número menor de observaciones.',
      },
    ],
    Math.max(2, roundTo(Math.abs(stats.mean) * 0.1, 1)),
  );

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: ansFmt,
      numericValue: stats.mean,
      isCorrect: true,
      explanation: `Correcta: ${formatSpanishNumber(stats.total, decimals)} / ${rows.length} ≈ ${ansFmt}.`,
    },
    ...distractors.map((d, idx) => ({
      label: OPTION_LABELS[idx + 1]!,
      contentMarkdown: `${formatSpanishNumber(d.value, 1)}${formatUnit(dataset.unit)}`,
      numericValue: d.value,
      isCorrect: false,
      explanation: d.explanation,
    })),
  ];

  return {
    seedId: 'seed-mean-value',
    competencyName: 'Formulación y ejecución',
    difficulty: 'medium',
    expectedAnswerDisplay: ansFmt,
    expectedNumericValue: roundTo(stats.mean, 1),
    tolerance: 0.2,
    promptMarkdown: `Para dimensionar capacidad en el siguiente periodo, ¿cuál es el promedio aritmético de ${dataset.valueColumn} en la tabla "${dataset.title}"?`,
    generalExplanation: `Promedio = Suma total / Número de registros = ${formatSpanishNumber(stats.total, decimals)} / ${rows.length} ≈ ${ansFmt}.`,
    studyTip: 'Verifica que el promedio siempre quede entre el valor mínimo y el máximo de la tabla.',
    stepByStep: [
      `Sumar los ${rows.length} registros: ${formatSpanishNumber(stats.total, decimals)}.`,
      `Dividir entre ${rows.length}: ${ansFmt}.`,
    ],
    options,
    fingerprintSeed: `mean-${rows.length}-${stats.mean}`,
  };
}

/** Construye una semilla argumentativa comparando media y mediana (`Argumentación cuantitativa`). */
function buildMeanVsMedianArgumentSeed(dataset: QuantitativeDatasetInput): VerifiedQuantitativeSeed {
  const rows = dataset.rows;
  const stats = computeSeriesStatistics(rows.map((r) => r.value));
  const diff = roundTo(stats.mean - stats.median, 2);

  if (Math.abs(diff) < 0.05) {
    return buildArgumentationSeed(dataset);
  }

  const meanHigher = diff > 0;
  const directionWord = meanHigher ? 'superior' : 'inferior';
  const correctContent = `Falsa, porque la media (${formatSpanishNumber(stats.mean, 1)}) es ${directionWord} a la mediana (${formatSpanishNumber(stats.median, 1)}) debido a la asimetría de los datos.`;

  const options: VerifiedQuantitativeOption[] = [
    {
      label: 'A',
      contentMarkdown: correctContent,
      isCorrect: true,
      explanation: `Correcta: media = ${formatSpanishNumber(stats.mean, 1)}${formatUnit(dataset.unit)} y mediana = ${formatSpanishNumber(stats.median, 1)}${formatUnit(dataset.unit)}.`,
    },
    {
      label: 'B',
      contentMarkdown: 'Verdadera, porque la media y la mediana coinciden en cualquier conjunto de datos cuantitativos.',
      isCorrect: false,
      explanation: 'Solo coinciden en distribuciones simétricas; ante valores extremos se separan.',
    },
    {
      label: 'C',
      contentMarkdown: `Falsa, porque la mediana (${formatSpanishNumber(stats.median, 1)}) siempre supera al valor máximo de la tabla.`,
      isCorrect: false,
      explanation: 'La mediana es un valor central y nunca puede superar al máximo.',
    },
    {
      label: 'D',
      contentMarkdown: 'Indeterminable, porque no es posible calcular la mediana cuando hay datos continuos.',
      isCorrect: false,
      explanation: 'La mediana siempre puede calcularse ordenando los valores numéricos de menor a mayor.',
    },
  ];

  return {
    seedId: 'seed-mean-median-arg',
    competencyName: 'Argumentación cuantitativa',
    difficulty: 'high',
    expectedAnswerDisplay: correctContent,
    expectedNumericValue: null,
    tolerance: 0,
    promptMarkdown: `Un reporte técnico afirma que en "${dataset.title}" la media aritmética y la mediana tienen exactamente el mismo valor. Esta afirmación es:`,
    generalExplanation: `Al ordenar los ${rows.length} valores se obtiene media = ${formatSpanishNumber(stats.mean, 1)}${formatUnit(dataset.unit)} y mediana = ${formatSpanishNumber(stats.median, 1)}${formatUnit(dataset.unit)}. Como difieren en ${formatSpanishNumber(Math.abs(diff), 1)}${formatUnit(dataset.unit)}, la afirmación es falsa.`,
    studyTip: 'La media se desplaza hacia los valores extremos; la mediana resiste mejor la asimetría.',
    stepByStep: [
      `Calcular la media: ${formatSpanishNumber(stats.total, 1)} / ${rows.length} = ${formatSpanishNumber(stats.mean, 1)}.`,
      `Ordenar los datos y hallar la mediana: ${formatSpanishNumber(stats.median, 1)}.`,
      `Comparar ambas medidas: diferencia = ${formatSpanishNumber(Math.abs(diff), 1)}.`,
    ],
    options,
    fingerprintSeed: `mm-arg-${stats.mean}-${stats.median}`,
  };
}

/**
 * Construye hasta 3 semillas matemáticamente verificadas a partir de un dataset tabular
 * (una por cada competencia Saber Pro de Razonamiento Cuantitativo).
 * Con `randomizeVariant: true` rota entre 7 moldes distintos de ingeniería para evitar repetición.
 */
export function buildVerifiedSeedsFromSeries(
  dataset: QuantitativeDatasetInput,
  options: { randomizeVariant?: boolean } = {},
): VerifiedQuantitativeSeed[] {
  const validRows = dataset.rows.filter(
    (row) => row.label.trim().length > 0 && Number.isFinite(row.value) && row.value >= 0,
  );
  const total = decimalSum(validRows.map((r) => r.value)).toNumber();

  if (validRows.length < 4 || total <= 0) {
    return [];
  }

  const normalizedDataset: QuantitativeDatasetInput = {
    ...dataset,
    rows: validRows,
  };

  if (!options.randomizeVariant) {
    return [
      buildShareSeed(normalizedDataset),
      buildChangeOrAverageSeed(normalizedDataset),
      buildArgumentationSeed(normalizedDataset),
    ];
  }

  const interpBuilders = [buildShareSeed, buildRangeGapSeed];
  const formBuilders = [buildChangeOrAverageSeed, buildLinearProjectionSeed, buildMeanThresholdSeed];
  const argBuilders = [buildArgumentationSeed, buildMeanVsMedianArgumentSeed];

  const interp = interpBuilders[randomInt(0, interpBuilders.length - 1)]!;
  const form = formBuilders[randomInt(0, formBuilders.length - 1)]!;
  const arg = argBuilders[randomInt(0, argBuilders.length - 1)]!;

  return [
    interp(normalizedDataset),
    form(normalizedDataset),
    arg(normalizedDataset),
  ];
}

/** Crea el estímulo tabular compatible con `ImportStimulusDto` a partir del dataset. */
export function buildStimulusFromDataset(dataset: QuantitativeDatasetInput): ImportStimulusDto {
  const clientKey = `rc-stim-${createHash('sha256')
    .update(`${dataset.sourceTag}|${dataset.title}|${dataset.rows.map((r) => `${r.label}:${r.value}`).join(',')}`)
    .digest('hex')
    .slice(0, 16)}`;

  return {
    clientKey,
    title: dataset.title,
    contentType: 'table',
    bodyMarkdown: buildMarkdownTable(dataset),
    sourceCitation: dataset.sourceCitation,
    sourceUrl: dataset.sourceUrl,
    license: dataset.license,
  };
}

/** Genera una huella SHA-256 única y determinista por pregunta para evitar duplicados en BD. */
export function buildQuantitativeFingerprint(
  sourceTag: QuantitativeDatasetInput['sourceTag'],
  title: string,
  promptMarkdown: string,
  extraNonce?: string,
): string {
  const base = `${sourceTag}|${title}|${promptMarkdown.trim().toLowerCase()}${extraNonce ? `|${extraNonce}` : ''}`;
  const hash = createHash('sha256').update(base).digest('hex').slice(0, 24);
  return `rc-${sourceTag}-${hash}`;
}

/** Convierte una semilla verificada en `ImportQuestionDto` listo para guardar en Supabase. */
export function mapSeedToImportQuestion(
  dataset: QuantitativeDatasetInput,
  stimulusKey: string,
  seed: VerifiedQuantitativeSeed,
): ImportQuestionDto {
  const nonce =
    dataset.sourceTag === 'parametric'
      ? `${seed.fingerprintSeed}-${dataset.rows.map((r) => r.value).join('-')}`
      : undefined;

  return {
    competencyName: seed.competencyName,
    stimulusKey,
    questionType: 'single_choice',
    difficulty: seed.difficulty,
    promptMarkdown: seed.promptMarkdown,
    generalExplanation: seed.generalExplanation,
    studyTip: seed.studyTip,
    origin: dataset.sourceTag === 'parametric' ? 'parametric' : 'public_api',
    fingerprint: buildQuantitativeFingerprint(
      dataset.sourceTag,
      dataset.title,
      seed.promptMarkdown,
      nonce,
    ),
    options: seed.options.map((opt) => ({
      label: opt.label,
      contentMarkdown: opt.contentMarkdown,
      isCorrect: opt.isCorrect,
      explanation: opt.explanation,
    })),
  };
}

/**
 * Construye un lote completo y 100 % determinista (estímulo en tabla + preguntas verificadas)
 * sin requerir llamadas a LLMs. Se usa como respaldo confiable y para el generador TS.
 */
export function buildDeterministicBatchFromDataset(
  dataset: QuantitativeDatasetInput,
  maxQuestions: number = 3,
  randomizeVariant: boolean = true,
): { stimulus: ImportStimulusDto; questions: ImportQuestionDto[] } {
  const stimulus = buildStimulusFromDataset(dataset);
  const seeds = buildVerifiedSeedsFromSeries(dataset, { randomizeVariant }).slice(
    0,
    Math.max(0, maxQuestions),
  );
  const questions = seeds.map((seed) =>
    mapSeedToImportQuestion(dataset, stimulus.clientKey!, seed),
  );
  return { stimulus, questions };
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

interface ParametricTableTemplate {
  title: string;
  contextIntro: string;
  labelColumn: string;
  valueColumn: string;
  unit: string;
  labels: string[];
  minBase: number;
  maxBase: number;
  minStep: number;
  maxStep: number;
}

/** Retorna los últimos `count` años calendario hasta el año actual (evita fechas estáticas viejas). */
export function getRecentYearLabels(count: number = 4): string[] {
  const currentYear = new Date().getFullYear();
  return Array.from({ length: count }, (_, idx) => String(currentYear - count + 1 + idx));
}

function buildParametricTemplates(): ParametricTableTemplate[] {
  const years = getRecentYearLabels(4);
  return [
    {
      title: 'Pasajeros diarios en una línea de transporte masivo',
      contextIntro:
        'La siguiente tabla resume el promedio diario de pasajeros (en miles) movilizados por una línea de transporte masivo durante los últimos cuatro años.',
      labelColumn: 'Año',
      valueColumn: 'Pasajeros diarios',
      unit: 'miles',
      labels: years,
      minBase: 110,
      maxBase: 220,
      minStep: 18,
      maxStep: 65,
    },
    {
      title: 'Energía solar instalada en parques municipales',
      contextIntro:
        'Una red de ingeniería energética registró la capacidad instalada de energía solar fotovoltaica (en MW) durante los últimos cuatro años.',
      labelColumn: 'Año',
      valueColumn: 'Capacidad solar',
      unit: 'MW',
      labels: years,
      minBase: 40,
      maxBase: 95,
      minStep: 12,
      maxStep: 42,
    },
    {
      title: 'Consumo energético en un centro de datos regional',
      contextIntro:
        'El equipo de infraestructura registró el consumo anual de energía eléctrica (en MWh) de un centro de datos en la nube.',
      labelColumn: 'Año',
      valueColumn: 'Consumo',
      unit: 'MWh',
      labels: years,
      minBase: 320,
      maxBase: 580,
      minStep: 40,
      maxStep: 125,
    },
    {
      title: 'Solicitudes procesadas por un clúster de microservicios',
      contextIntro:
        'La plataforma de monitoreo consolidó el volumen diario promedio de peticiones (en millones) atendidas por un sistema distribuido.',
      labelColumn: 'Trimestre',
      valueColumn: 'Peticiones',
      unit: 'millones',
      labels: ['T1', 'T2', 'T3', 'T4'],
      minBase: 14,
      maxBase: 42,
      minStep: 5,
      maxStep: 18,
    },
    {
      title: 'Caudal tratado en una planta de potabilización',
      contextIntro:
        'Una planta de ingeniería hidráulica reportó el caudal promedio diario procesado (en miles de m³) en cuatro estaciones de bombeo.',
      labelColumn: 'Estación',
      valueColumn: 'Caudal tratado',
      unit: 'mil m³',
      labels: ['Norte', 'Sur', 'Oriente', 'Occidente'],
      minBase: 85,
      maxBase: 210,
      minStep: 22,
      maxStep: 70,
    },
    {
      title: 'Rendimiento de líneas de manufactura industrial',
      contextIntro:
        'La gerencia de planta registró las unidades conformes producidas por turno en cuatro líneas automatizadas de ensamble.',
      labelColumn: 'Línea',
      valueColumn: 'Unidades',
      unit: '',
      labels: ['Línea A', 'Línea B', 'Línea C', 'Línea D'],
      minBase: 240,
      maxBase: 520,
      minStep: 45,
      maxStep: 160,
    },
    {
      title: 'Estudiantes matriculados en programas de ingeniería',
      contextIntro:
        'La oficina de planeación universitaria consolidó la matrícula activa en cuatro programas de pregrado de ingeniería.',
      labelColumn: 'Programa',
      valueColumn: 'Estudiantes',
      unit: '',
      labels: ['Sistemas', 'Industrial', 'Civil', 'Electrónica'],
      minBase: 260,
      maxBase: 620,
      minStep: 50,
      maxStep: 180,
    },
    {
      title: 'Despacho portuario de contenedores refrigerados',
      contextIntro:
        'Un operador logístico midió el número de contenedores refrigerados movilizados durante cuatro trimestres consecutivos.',
      labelColumn: 'Trimestre',
      valueColumn: 'Contenedores',
      unit: '',
      labels: ['T1', 'T2', 'T3', 'T4'],
      minBase: 140,
      maxBase: 290,
      minStep: 28,
      maxStep: 88,
    },
  ];
}

/**
 * Generador paramétrico propio de tablas en TypeScript.
 * Produce escenarios de ingeniería con años dinámicos y variaciones distintas entre intervalos
 * para que cada intento genere tablas nuevas y verificadas sin depender de APIs externas.
 */
export function generateParametricTableDataset(): QuantitativeDatasetInput {
  const templates = buildParametricTemplates();
  const template = templates[randomInt(0, templates.length - 1)]!;

  let current = randomInt(template.minBase, template.maxBase);
  const rows: QuantitativeSeriesRow[] = template.labels.map((label, idx) => {
    if (idx > 0) {
      // Alterna incrementos de distinto tamaño para evitar tasas porcentuales idénticas.
      const delta = randomInt(template.minStep, template.maxStep);
      const direction = idx === 2 && Math.random() < 0.35 ? -1 : 1;
      current = Math.max(Math.round(template.minBase * 0.6), current + direction * delta);
    }
    return { label, value: current };
  });

  return {
    title: template.title,
    contextIntro: template.contextIntro,
    labelColumn: template.labelColumn,
    valueColumn: template.valueColumn,
    unit: template.unit,
    rows,
    sourceCitation: 'Tabla paramétrica verificada en TypeScript — Saber Pro Simulator.',
    license: 'CC BY 4.0',
    sourceTag: 'parametric',
    valueDecimals: 0,
  };
}
