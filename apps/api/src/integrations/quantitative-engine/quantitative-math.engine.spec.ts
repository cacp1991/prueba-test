import { describe, expect, it } from 'vitest';
import {
  buildDeterministicBatchFromDataset,
  buildMarkdownTable,
  buildVerifiedSeedsFromSeries,
  computeSeriesStatistics,
  evaluateVerifiedFormula,
  formatSpanishNumber,
  generateParametricTableDataset,
  getRecentYearLabels,
  numbersMatch,
  parseNumericToken,
  projectNextLinearValue,
  RAZONAMIENTO_CUANTITATIVO_COMPETENCIES,
  roundTo,
  sanitizeDisplayText,
  type QuantitativeDatasetInput,
} from './quantitative-math.engine.js';

const sampleDataset: QuantitativeDatasetInput = {
  title: 'Usuarios de biblioteca por año',
  contextIntro: 'La tabla muestra el número de usuarios registrados entre 2021 y 2024.',
  labelColumn: 'Año',
  valueColumn: 'Usuarios',
  unit: 'personas',
  rows: [
    { label: '2021', value: 100 },
    { label: '2022', value: 120 },
    { label: '2023', value: 180 },
    { label: '2024', value: 200 },
  ],
  sourceCitation: 'Fuente de prueba.',
  license: 'CC BY 4.0',
  sourceTag: 'worldbank',
  valueDecimals: 0,
};

describe('quantitative-math.engine', () => {
  it('formats numbers using Colombian/Spanish separators', () => {
    expect(formatSpanishNumber(1250.5, 1)).toBe('1.250,5');
    expect(formatSpanishNumber(4800000, 0)).toBe('4.800.000');
    expect(formatSpanishNumber(43.2, 1)).toBe('43,2');
    expect(formatSpanishNumber(-12.5, 1)).toBe('−12,5');
  });

  it('parses Spanish, English, currency, negative and fractional numeric tokens', () => {
    expect(parseNumericToken('43,2 %')).toBeCloseTo(43.2, 4);
    expect(parseNumericToken('43.2%')).toBeCloseTo(43.2, 4);
    expect(parseNumericToken('$4.800.000')).toBe(4800000);
    expect(parseNumericToken('1.250,5 GWh')).toBeCloseTo(1250.5, 4);
    expect(parseNumericToken('1,250.5')).toBeCloseTo(1250.5, 4);
    expect(parseNumericToken('−12,5 %')).toBeCloseTo(-12.5, 4);
    expect(parseNumericToken('1/6')).toBeCloseTo(1 / 6, 4);
    expect(parseNumericToken('Sin datos numéricos')).toBeNull();
  });

  it('matches numbers within the expected tolerance', () => {
    expect(numbersMatch(33.3, 33.33, 0.2)).toBe(true);
    expect(numbersMatch(34.0, 33.33, 0.2)).toBe(false);
  });

  it('renders markdown tables compatible with the frontend parser', () => {
    const md = buildMarkdownTable(sampleDataset);
    expect(md).toContain('| Año | Usuarios (personas) |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| 2024 | 200 |');
  });

  it('builds 3 verified seeds covering all 3 Saber Pro competencies with exact math', () => {
    const seeds = buildVerifiedSeedsFromSeries(sampleDataset);
    expect(seeds).toHaveLength(3);

    const competencies = seeds.map((s) => s.competencyName);
    expect(competencies).toEqual([...RAZONAMIENTO_CUANTITATIVO_COMPETENCIES]);

    // Total = 100 + 120 + 180 + 200 = 600. 2024 (200) -> 33.3 %, 2021 (100) -> 16.7 %.
    const shareSeed = seeds.find((s) => s.seedId === 'seed-share')!;
    expect(shareSeed.expectedNumericValue).not.toBeNull();
    expect(shareSeed.options).toHaveLength(4);
    expect(shareSeed.options.filter((o) => o.isCorrect)).toHaveLength(1);
    expect(new Set(shareSeed.options.map((o) => o.contentMarkdown)).size).toBe(4);

    // Variation 2021 -> 2024: (200 - 100) / 100 * 100 = 100 %.
    const changeSeed = seeds.find((s) => s.seedId === 'seed-pct-change')!;
    expect(changeSeed.expectedNumericValue).toBe(100);
    expect(new Set(changeSeed.options.map((o) => o.contentMarkdown)).size).toBe(4);

    // Consecutive rates: +20 %, +50 %, +11.11 % -> claim of constant rate is FALSE.
    const argSeed = seeds.find((s) => s.seedId === 'seed-rate-argument')!;
    expect(argSeed.expectedNumericValue).toBeNull();
    expect(argSeed.expectedAnswerDisplay.toLowerCase()).toContain('falsa');
  });

  it('returns empty seeds for datasets with fewer than 4 valid rows', () => {
    const small: QuantitativeDatasetInput = {
      ...sampleDataset,
      rows: sampleDataset.rows.slice(0, 3),
    };
    expect(buildVerifiedSeedsFromSeries(small)).toEqual([]);
  });

  it('generates parametric table batches linked via stimulusKey', () => {
    const dataset = generateParametricTableDataset();
    expect(dataset.rows.length).toBeGreaterThanOrEqual(4);

    const batch = buildDeterministicBatchFromDataset(dataset, 3);
    expect(batch.stimulus.contentType).toBe('table');
    expect(batch.stimulus.clientKey).toBeTruthy();
    expect(batch.questions).toHaveLength(3);
    for (const q of batch.questions) {
      expect(q.stimulusKey).toBe(batch.stimulus.clientKey);
      expect(q.origin).toBe('parametric');
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }
  });

  it('uses decimal.js rounding to eliminate IEEE-754 half-up drift', () => {
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(35.855, 2)).toBe(35.86);
  });

  it('computes descriptive statistics and linear projections via simple-statistics', () => {
    const stats = computeSeriesStatistics([100, 120, 140, 160]);
    expect(stats.count).toBe(4);
    expect(stats.total).toBe(520);
    expect(stats.mean).toBe(130);
    expect(stats.median).toBe(130);
    expect(stats.min).toBe(100);
    expect(stats.max).toBe(160);
    expect(stats.stdDev).toBeCloseTo(22.36, 2);

    expect(projectNextLinearValue([100, 120, 140, 160], 1)).toBe(180);
    expect(projectNextLinearValue([100], 1)).toBeNull();
  });

  it('evaluates safe mathjs formulas and rejects unsafe or invalid expressions', () => {
    expect(evaluateVerifiedFormula('(final - initial) / initial * 100', { initial: 80, final: 100 })).toBe(25);
    expect(evaluateVerifiedFormula('constructor.prototype', {})).toBeNull();
    expect(evaluateVerifiedFormula('import("fs")', {})).toBeNull();
    expect(evaluateVerifiedFormula('1 / 0', {})).toBeNull();
    expect(evaluateVerifiedFormula('', {})).toBeNull();
  });

  it('removes literal markdown bold markers and internal (Serie #NNN) labels', () => {
    expect(
      sanitizeDisplayText('Una biblioteca registró **190 préstamos** y **218 préstamos**.'),
    ).toBe('Una biblioteca registró 190 préstamos y 218 préstamos.');
    expect(
      sanitizeDisplayText('**Producción agrícola trimestral de una cooperativa (Serie #393)**'),
    ).toBe('Producción agrícola trimestral de una cooperativa');

    const dataset = generateParametricTableDataset();
    expect(dataset.title).not.toMatch(/\(Serie\s*#/i);

    const recentYears = getRecentYearLabels(4);
    expect(recentYears).toHaveLength(4);
    expect(recentYears[3]).toBe(String(new Date().getFullYear()));
    if (dataset.labelColumn === 'Año') {
      expect(dataset.rows.map((r) => r.label)).toEqual(recentYears);
    }

    const batch = buildDeterministicBatchFromDataset(dataset, 3);
    for (const q of batch.questions) {
      expect(q.promptMarkdown).not.toContain('**');
      expect(q.promptMarkdown).not.toMatch(/\(Serie\s*#/i);
    }
  });
});
