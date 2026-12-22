export type StimulusBlock =
  | { type: 'text'; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'mermaid'; code: string };

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparatorRow(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

/**
 * Safely parses stimulus markdown into plain text blocks, structured tables,
 * and fenced Mermaid.js diagrams without using innerHTML for user/AI prose.
 */
export function parseStimulusBlocks(raw: string): StimulusBlock[] {
  const lines = raw.split(/\r?\n/);
  const blocks: StimulusBlock[] = [];
  let textBuffer: string[] = [];
  let i = 0;

  const flushText = (): void => {
    const joined = textBuffer.join('\n').trim();
    if (joined) {
      blocks.push({ type: 'text', content: joined });
    }
    textBuffer = [];
  };

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (/^```mermaid$/i.test(trimmed)) {
      flushText();
      const mermaidLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        mermaidLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) {
        i += 1; // skip closing fence
      }
      const code = mermaidLines.join('\n').trim();
      if (code) {
        blocks.push({ type: 'mermaid', code });
      }
      continue;
    }

    const next = lines[i + 1] ?? '';

    if (trimmed.startsWith('|') && next.trim().startsWith('|') && isSeparatorRow(next)) {
      flushText();
      const headers = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i] ?? ''));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    textBuffer.push(line);
    i += 1;
  }

  flushText();
  return blocks;
}

/**
 * Elimina marcadores Markdown literales (`**...**`, `__...__`) y sufijos internos
 * como `(Serie #393)` para mostrar enunciados y títulos limpios en la interfaz.
 */
export function cleanDisplayText(raw: string): string {
  return raw
    .replace(/\s*\(Serie\s*#\d+\)/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function computeStimulusRangeLabel(
  questions: Array<{ itemOrder: number; stimulus: { id: string } | null }>,
  currentStimulusId: string | null,
  fallbackOrder: number,
): string {
  if (!currentStimulusId) {
    return `Pregunta ${fallbackOrder}`;
  }
  const matching = questions
    .filter((q) => q.stimulus?.id === currentStimulusId)
    .map((q) => q.itemOrder)
    .sort((a, b) => a - b);

  if (matching.length <= 1) {
    return `Pregunta ${matching[0] ?? fallbackOrder}`;
  }

  const first = matching[0]!;
  const last = matching[matching.length - 1]!;
  const isContiguous = last - first + 1 === matching.length;
  return isContiguous ? `Preguntas ${first}–${last}` : `Preguntas ${matching.join(', ')}`;
}
