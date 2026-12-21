import { Injectable } from '@nestjs/common';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface DatamuseWord {
  word: string;
  defs?: string[];
}

const DEFAULT_TOPICS = ['education', 'technology', 'nature', 'travel', 'health', 'science'];

@Injectable()
export class DatamuseEnglishSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'datamuse' as const;

  async fetchBatch(_moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const topic = DEFAULT_TOPICS[Math.floor(Math.random() * DEFAULT_TOPICS.length)]!;
    const response = await fetch(
      `https://api.datamuse.com/words?ml=${encodeURIComponent(topic)}&md=d&max=25`,
      { signal: AbortSignal.timeout(8000) },
    );

    if (!response.ok) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const words = ((await response.json()) as DatamuseWord[]).filter(
      (item) => item.word && item.defs && item.defs.length > 0 && !item.word.includes(' '),
    );

    if (words.length < 4) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    const questions: GeneratedContentBatch['questions'] = [];
    const safeCount = Math.min(Math.max(count, 1), 5);

    for (let i = 0; i < safeCount && i < words.length; i++) {
      const target = words[i]!;
      const rawDef = target.defs![0]!.replace(/^[a-z]+\t/i, '').trim();
      const distractors = words
        .filter((w) => w.word !== target.word)
        .slice(0, 3)
        .map((w) => w.word);

      if (distractors.length < 3 || rawDef.length < 10) {
        continue;
      }

      questions.push({
        competencyName: 'Vocabulario y definiciones',
        questionType: 'matching',
        difficulty: 'medium',
        origin: 'public_api',
        fingerprint: `datamuse-${topic}-${target.word.toLowerCase()}`,
        promptMarkdown: `Read the definition and choose the best matching English word (topic: *${topic}*):\n\n"${rawDef}"`,
        generalExplanation: `The word "${target.word}" matches the definition "${rawDef}".`,
        studyTip: 'Associate new words with their category and usage context rather than isolated translations.',
        options: [
          {
            label: 'A',
            contentMarkdown: target.word,
            isCorrect: true,
            explanation: `Correct: "${target.word}" directly matches this definition.`,
          },
          ...distractors.map((word, idx) => ({
            label: ['B', 'C', 'D'][idx]!,
            contentMarkdown: word,
            isCorrect: false,
            explanation: `"${word}" belongs to the same topic field but carries a different meaning.`,
          })),
        ],
      });
    }

    return {
      source: this.sourceName,
      stimuli: [],
      questions,
      resources: [
        {
          title: `Datamuse Open Vocabulary Explorer (${topic})`,
          resourceType: 'reading',
          url: `https://www.onelook.com/?w=${encodeURIComponent(topic)}`,
          authorOrSource: 'Datamuse API',
          license: 'Public API',
          summary: `Open lexical associations and definitions related to "${topic}".`,
          isOfficial: false,
        },
      ],
    };
  }
}
