/**
 * Utilities for cleaning public-domain texts (Gutendex / Project Gutenberg),
 * reconstructing OpenAlex inverted-index abstracts, and slicing coherent
 * reading excerpts suitable for Saber Pro Lectura Crítica items.
 */

export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
): string {
  if (!invertedIndex) {
    return '';
  }

  let maxIndex = -1;
  for (const positions of Object.values(invertedIndex)) {
    for (const pos of positions) {
      if (pos > maxIndex) {
        maxIndex = pos;
      }
    }
  }

  if (maxIndex < 0) {
    return '';
  }

  const words = Array.from({ length: maxIndex + 1 }, () => '');
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      if (pos >= 0 && pos <= maxIndex) {
        words[pos] = word;
      }
    }
  }

  return words.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export function stripGutenbergBoilerplate(rawText: string): string {
  let text = rawText.replace(/\r\n/g, '\n');

  const startMarker = /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[\s\S]*?\*\*\*/i;
  const endMarker = /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i;

  const startMatch = text.match(startMarker);
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }

  const endMatch = text.match(endMarker);
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
  }

  return text.trim();
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

/**
 * Extracts a coherent reading passage between `minWords` and `maxWords`,
 * preferring full paragraphs and sentence boundaries.
 */
export function extractCoherentExcerpt(
  rawText: string,
  options: { minWords?: number; maxWords?: number; preferRandomOffset?: boolean } = {},
): string {
  const minWords = options.minWords ?? 160;
  const maxWords = options.maxWords ?? 320;
  const preferRandomOffset = options.preferRandomOffset ?? false;

  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned) {
    return '';
  }

  // Filter out very short header/index lines and preserve substantive paragraphs
  const paragraphs = cleaned
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 80 && countWords(p) >= 15);

  const sourceParagraphs = paragraphs.length > 0 ? paragraphs : [cleaned.replace(/\n/g, ' ')];

  let startIndex = 0;
  if (preferRandomOffset && sourceParagraphs.length > 6) {
    const safeMin = Math.floor(sourceParagraphs.length * 0.15);
    const safeMax = Math.max(safeMin, Math.floor(sourceParagraphs.length * 0.75));
    startIndex = safeMin + Math.floor(Math.random() * (safeMax - safeMin + 1));
  }

  const selected: string[] = [];
  let totalWords = 0;

  for (let i = startIndex; i < sourceParagraphs.length; i++) {
    const para = sourceParagraphs[i]!;
    const paraWords = countWords(para);
    if (totalWords + paraWords > maxWords && totalWords >= minWords) {
      break;
    }
    selected.push(para);
    totalWords += paraWords;
    if (totalWords >= maxWords) {
      break;
    }
  }

  let excerpt = selected.join('\n\n').trim();

  if (countWords(excerpt) > maxWords) {
    const words = excerpt.split(/\s+/).slice(0, maxWords).join(' ');
    const lastSentenceEnd = Math.max(
      words.lastIndexOf('.'),
      words.lastIndexOf('!'),
      words.lastIndexOf('?'),
    );
    excerpt = lastSentenceEnd > Math.floor(words.length * 0.6)
      ? words.slice(0, lastSentenceEnd + 1)
      : `${words}...`;
  }

  return excerpt.trim();
}
