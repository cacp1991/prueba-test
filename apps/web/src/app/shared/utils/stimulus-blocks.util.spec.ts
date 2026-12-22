import { describe, expect, it } from 'vitest';
import { parseStimulusBlocks } from './stimulus-blocks.util';

describe('parseStimulusBlocks', () => {
  it('parses prose, Markdown table, and fenced mermaid blocks in order', () => {
    const raw = [
      'Contexto inicial del problema.',
      '',
      '| Actividad | Duración |',
      '| --- | --- |',
      '| A | 3 |',
      '| B | 5 |',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      'Conclusión del enunciado.',
    ].join('\n');

    const blocks = parseStimulusBlocks(raw);
    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toEqual({ type: 'text', content: 'Contexto inicial del problema.' });
    expect(blocks[1]).toEqual({
      type: 'table',
      headers: ['Actividad', 'Duración'],
      rows: [
        ['A', '3'],
        ['B', '5'],
      ],
    });
    expect(blocks[2]).toEqual({
      type: 'mermaid',
      code: 'flowchart LR\n  A --> B',
    });
    expect(blocks[3]).toEqual({ type: 'text', content: 'Conclusión del enunciado.' });
  });
});
