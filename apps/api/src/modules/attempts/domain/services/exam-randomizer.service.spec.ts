import { describe, expect, it } from 'vitest';
import { ExamRandomizerService } from './exam-randomizer.service.js';

describe('ExamRandomizerService', () => {
  const service = new ExamRandomizerService();

  it('prioritizes unseen questions and keeps shared stimulus items grouped together', () => {
    const candidates = [
      { id: 'seen-1', stimulusId: null, optionIds: ['a', 'b', 'c', 'd'] },
      { id: 'stim-q1', stimulusId: 'stim-A', optionIds: ['a', 'b', 'c', 'd'] },
      { id: 'stim-q2', stimulusId: 'stim-A', optionIds: ['a', 'b', 'c', 'd'] },
      { id: 'unseen-solo', stimulusId: null, optionIds: ['a', 'b', 'c', 'd'] },
    ];

    const selected = service.selectForAttempt(candidates, 3, new Set(['seen-1']));

    expect(selected).toHaveLength(3);
    expect(selected.map((s) => s.questionId)).not.toContain('seen-1');

    // Stimulus items should be adjacent
    const idx1 = selected.findIndex((s) => s.questionId === 'stim-q1');
    const idx2 = selected.findIndex((s) => s.questionId === 'stim-q2');
    expect(Math.abs(idx1 - idx2)).toBe(1);

    // Every item preserves all 4 option IDs
    for (const item of selected) {
      expect([...item.optionOrder].sort()).toEqual(['a', 'b', 'c', 'd']);
    }
  });
});
