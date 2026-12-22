import { describe, expect, it } from 'vitest';
import {
  buildVerifiedSeedsFromSeries,
  type QuantitativeDatasetInput,
} from '../quantitative-engine/quantitative-math.engine.js';
import { verifyAndMapQuantitativeBatch } from './quantitative-question.schema.js';

const dataset: QuantitativeDatasetInput = {
  title: 'Exportaciones agrícolas',
  contextIntro: 'Serie anual en millones de dólares.',
  labelColumn: 'Año',
  valueColumn: 'Exportaciones',
  unit: 'MUSD',
  rows: [
    { label: '2021', value: 100 },
    { label: '2022', value: 120 },
    { label: '2023', value: 150 },
    { label: '2024', value: 200 },
  ],
  sourceCitation: 'Banco Mundial (prueba)',
  license: 'CC BY 4.0',
  sourceTag: 'worldbank',
  valueDecimals: 0,
};

describe('verifyAndMapQuantitativeBatch', () => {
  it('accepts AI questions whose correct answer matches the TypeScript calculation', () => {
    const seeds = buildVerifiedSeedsFromSeries(dataset);
    const changeSeed = seeds.find((s) => s.seedId === 'seed-pct-change')!;
    expect(changeSeed.expectedNumericValue).toBe(100);

    const result = verifyAndMapQuantitativeBatch(dataset, [changeSeed], {
      questions: [
        {
          seedId: 'seed-pct-change',
          competencyName: 'Formulación y ejecución',
          difficulty: 'medium',
          promptMarkdown: '¿Cuál fue la variación porcentual de exportaciones entre 2021 y 2024?',
          options: [
            { label: 'A', contentMarkdown: '100,0 %', isCorrect: true, explanation: 'Correcta: (200 - 100) / 100 * 100.' },
            { label: 'B', contentMarkdown: '50,0 %', isCorrect: false, explanation: 'Divide erróneamente por el valor final.' },
            { label: 'C', contentMarkdown: '200,0 %', isCorrect: false, explanation: 'Confunde el factor total con el aumento.' },
            { label: 'D', contentMarkdown: '75,0 %', isCorrect: false, explanation: 'Calcula una variación inexacta.' },
          ],
          generalExplanation: 'Al dividir el incremento (100) entre la base inicial (100) se obtiene 100 %.',
          studyTip: 'Divide siempre por la base inicial.',
        },
      ],
    });

    expect(result.aiAcceptedCount).toBe(1);
    expect(result.tsFallbackCount).toBe(0);
    expect(result.questions[0]?.promptMarkdown).toContain('exportaciones entre 2021 y 2024');
  });

  it('rejects hallucinated LLM arithmetic and falls back to the verified TypeScript seed', () => {
    const seeds = buildVerifiedSeedsFromSeries(dataset);
    const changeSeed = seeds.find((s) => s.seedId === 'seed-pct-change')!;

    const result = verifyAndMapQuantitativeBatch(dataset, [changeSeed], {
      questions: [
        {
          seedId: 'seed-pct-change',
          competencyName: 'Formulación y ejecución',
          difficulty: 'medium',
          promptMarkdown: '¿Cuál fue la variación porcentual entre 2021 y 2024 (IA errónea)?',
          options: [
            // Incorrect math: claims 85 % instead of 100 %
            { label: 'A', contentMarkdown: '85,0 %', isCorrect: true, explanation: 'Error intencional de la IA.' },
            { label: 'B', contentMarkdown: '50,0 %', isCorrect: false, explanation: 'Distractor cualquiera.' },
            { label: 'C', contentMarkdown: '120,0 %', isCorrect: false, explanation: 'Distractor cualquiera.' },
            { label: 'D', contentMarkdown: '200,0 %', isCorrect: false, explanation: 'Distractor cualquiera.' },
          ],
          generalExplanation: 'Explicación de prueba con aritmética alucinada por la IA.',
        },
      ],
    });

    expect(result.aiAcceptedCount).toBe(0);
    expect(result.tsFallbackCount).toBe(1);
    expect(result.questions[0]?.promptMarkdown).toBe(changeSeed.promptMarkdown);
  });

  it('rejects AI questions where a distractor duplicates the correct numeric value', () => {
    const seeds = buildVerifiedSeedsFromSeries(dataset);
    const changeSeed = seeds.find((s) => s.seedId === 'seed-pct-change')!;

    const result = verifyAndMapQuantitativeBatch(dataset, [changeSeed], {
      questions: [
        {
          seedId: 'seed-pct-change',
          competencyName: 'Formulación y ejecución',
          difficulty: 'medium',
          promptMarkdown: 'Pregunta con distractor numérico duplicado respecto a la correcta.',
          options: [
            { label: 'A', contentMarkdown: '100,0 %', isCorrect: true, explanation: 'Correcta verificada.' },
            { label: 'B', contentMarkdown: '100 % exacto', isCorrect: false, explanation: 'Colisión numérica.' },
            { label: 'C', contentMarkdown: '50,0 %', isCorrect: false, explanation: 'Distractor válido.' },
            { label: 'D', contentMarkdown: '200,0 %', isCorrect: false, explanation: 'Distractor válido.' },
          ],
          generalExplanation: 'Explicación de prueba con distractor duplicado en valor numérico.',
        },
      ],
    });

    expect(result.aiAcceptedCount).toBe(0);
    expect(result.tsFallbackCount).toBe(1);
  });
});
