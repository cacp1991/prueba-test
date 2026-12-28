import { describe, expect, it } from 'vitest';
import {
  countWords,
  extractCoherentExcerpt,
  reconstructOpenAlexAbstract,
  stripGutenbergBoilerplate,
} from './text-excerpt.util.js';

describe('text-excerpt.util', () => {
  it('reconstructs OpenAlex inverted index abstracts in word order', () => {
    const invertedIndex = {
      La: [0],
      lectura: [1],
      crítica: [2],
      fortalece: [3],
      el: [4],
      criterio: [5],
      y: [6],
      la: [7],
      'argumentación.': [8],
    };

    expect(reconstructOpenAlexAbstract(invertedIndex)).toBe(
      'La lectura crítica fortalece el criterio y la argumentación.',
    );
  });

  it('returns empty string for null or empty inverted index', () => {
    expect(reconstructOpenAlexAbstract(null)).toBe('');
    expect(reconstructOpenAlexAbstract({})).toBe('');
  });

  it('strips Project Gutenberg start and end boilerplate markers', () => {
    const raw = [
      'Header info',
      '*** START OF THE PROJECT GUTENBERG EBOOK DON QUIJOTE ***',
      'En un lugar de la Mancha, de cuyo nombre no quiero acordarme.',
      '*** END OF THE PROJECT GUTENBERG EBOOK DON QUIJOTE ***',
      'Footer license info',
    ].join('\n');

    expect(stripGutenbergBoilerplate(raw)).toBe(
      'En un lugar de la Mancha, de cuyo nombre no quiero acordarme.',
    );
  });

  it('extracts a coherent excerpt bounded by maxWords', () => {
    const sentence =
      'El pensamiento crítico exige contrastar fuentes diversas antes de aceptar una afirmación como verdadera en el debate público.';
    const longText = Array.from({ length: 25 }, () => sentence).join(' ');

    const excerpt = extractCoherentExcerpt(longText, { minWords: 60, maxWords: 120 });
    expect(countWords(excerpt)).toBeGreaterThanOrEqual(60);
    expect(countWords(excerpt)).toBeLessThanOrEqual(121);
  });
});
