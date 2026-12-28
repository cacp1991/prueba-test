import { describe, expect, it } from 'vitest';
import { ParametricQuestionGenerator } from './parametric-question.generator.js';

describe('ParametricQuestionGenerator', () => {
  const generator = new ParametricQuestionGenerator();

  it('supports quantitative, projects, and engineering projects modules', () => {
    expect(generator.supports('razonamiento-cuantitativo')).toBe(true);
    expect(generator.supports('formulacion-proyectos')).toBe(true);
    expect(generator.supports('formulacion-proyectos-ingenieria')).toBe(true);
    expect(generator.supports('lectura-critica')).toBe(false);
  });

  it('generates valid single-choice items with exactly one correct option and unique fingerprints', () => {
    const items = [
      ...generator.generateForModule('razonamiento-cuantitativo', 2),
      ...generator.generateForModule('formulacion-proyectos', 2),
      ...generator.generateForModule('formulacion-proyectos-ingenieria', 2),
    ];

    expect(items).toHaveLength(6);
    const fingerprints = new Set(items.map((i) => i.fingerprint));
    expect(fingerprints.size).toBe(6);

    for (const item of items) {
      expect(item.options).toHaveLength(4);
      expect(item.options.filter((o) => o.isCorrect)).toHaveLength(1);
      expect(item.origin).toBe('parametric');
      for (const opt of item.options) {
        expect(opt.explanation.length).toBeGreaterThan(5);
      }
    }
  });

  it('generates diverse engineering quantitative batches covering all 3 competencies without markdown asterisks', () => {
    const batch = generator.generateBatchForModule('razonamiento-cuantitativo', 10);
    expect(batch.stimuli.length).toBeGreaterThanOrEqual(2);
    expect(batch.stimuli.every((s) => s.contentType === 'table')).toBe(true);
    expect(batch.questions).toHaveLength(10);

    const fingerprints = new Set(batch.questions.map((q) => q.fingerprint));
    expect(fingerprints.size).toBe(10);

    const competencies = new Set(batch.questions.map((q) => q.competencyName));
    expect(competencies.has('Interpretación y representación')).toBe(true);
    expect(competencies.has('Formulación y ejecución')).toBe(true);
    expect(competencies.has('Argumentación cuantitativa')).toBe(true);

    for (const q of batch.questions) {
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
      expect(q.promptMarkdown).not.toContain('**');
    }
  });
});
