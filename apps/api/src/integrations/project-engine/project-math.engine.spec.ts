import { describe, expect, it } from 'vitest';
import {
  buildAonMermaidDiagram,
  buildEngineeringProjectBatch,
  buildProjectFinanceBatch,
  calculateIrr,
  calculateNpv,
  calculateSensitivityNpv,
  solveAonCpm,
} from './project-math.engine.js';

describe('project-math.engine', () => {
  it('computes NPV accurately with Decimal precision', () => {
    // -100 + 50/1.1 + 60/1.21 = -100 + 45.4545 + 49.5868 = -4.96
    expect(calculateNpv(100, [50, 60], 0.1)).toBe(-4.96);
    expect(calculateNpv(100, [110], 0.1)).toBe(0);
  });

  it('computes IRR accurately via bisection', () => {
    const irr = calculateIrr(100, [110]);
    expect(irr).toBe(10);
    expect(calculateIrr(100, [-10, -20])).toBeNull();
  });

  it('computes stressed sensitivity NPV lower than base NPV when rate rises and flows drop', () => {
    const base = calculateNpv(100, [50, 50, 50], 0.1);
    const stressed = calculateSensitivityNpv(100, [50, 50, 50], 0.1, 0.04, 0.9);
    expect(stressed).toBeLessThan(base);
  });

  it('solves AON/CPM critical path and slack correctly', () => {
    const result = solveAonCpm([
      { id: 'A', duration: 2, predecessors: [] },
      { id: 'B', duration: 6, predecessors: ['A'] },
      { id: 'C', duration: 3, predecessors: ['A'] },
      { id: 'D', duration: 2, predecessors: ['C'] },
      { id: 'E', duration: 1, predecessors: ['B', 'D'] },
    ]);

    expect(result.totalDuration).toBe(9);
    expect(result.criticalPath).toEqual(['A', 'B', 'E']);
    const actC = result.schedule.find((s) => s.id === 'C');
    expect(actC?.slack).toBe(1);

    const mermaid = buildAonMermaidDiagram(
      [
        { id: 'A', duration: 2, predecessors: [] },
        { id: 'B', duration: 6, predecessors: ['A'] },
      ],
      ['A', 'B'],
    );
    expect(mermaid).toContain('flowchart LR');
    expect(mermaid).toContain('A --> B');
  });

  it('builds verified engineering and project finance batches with Mermaid and fallback questions', () => {
    const eng = buildEngineeringProjectBatch();
    expect(eng.stimulus.contentType).toBe('diagram');
    expect(eng.stimulus.bodyMarkdown).toContain('```mermaid');
    expect(eng.seeds).toHaveLength(3);
    expect(eng.fallbackQuestions).toHaveLength(3);

    const fin = buildProjectFinanceBatch();
    expect(fin.stimulus.contentType).toBe('table');
    expect(fin.seeds).toHaveLength(3);
    expect(fin.fallbackQuestions).toHaveLength(3);
    for (const q of fin.fallbackQuestions) {
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    }
  });
});
