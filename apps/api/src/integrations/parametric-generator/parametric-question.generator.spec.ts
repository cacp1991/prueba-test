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

  it('generates quantitative batches containing verified table stimuli and linked questions', () => {
    const batch = generator.generateBatchForModule('razonamiento-cuantitativo', 4);
    expect(batch.stimuli.length).toBeGreaterThanOrEqual(1);
    expect(batch.stimuli[0]?.contentType).toBe('table');
    expect(batch.questions).toHaveLength(4);

    const fingerprints = new Set(batch.questions.map((q) => q.fingerprint));
    expect(fingerprints.size).toBe(4);
    for (const q of batch.questions) {
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }
  });
});
