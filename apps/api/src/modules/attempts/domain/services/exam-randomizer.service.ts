import {
  isPromptTemplateRepeated,
  isTitleRepeated,
  isTooSimilarToHistory,
  type GenerationContext,
} from '../../../../integrations/ai-generator/question-similarity.util.js';

export interface RandomizableQuestionCandidate {
  id: string;
  stimulusId: string | null;
  optionIds: string[];
  promptMarkdown?: string;
  stimulusTitle?: string | null;
}

export interface SelectedAttemptItem {
  questionId: string;
  optionOrder: string[];
}

/**
 * Pure domain service implementing Fisher-Yates shuffling, full-history
 * anti-repetition (by ID and structural template), intra-exam deduplication,
 * coherent stimulus grouping, and option permutation.
 */
export class ExamRandomizerService {
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = tmp;
    }
    return copy;
  }

  /**
   * Returns only candidates whose ID was never seen and whose stimulus/prompt
   * does not match any historical template when `historyContext` is provided.
   */
  filterNovelCandidates(
    candidates: RandomizableQuestionCandidate[],
    seenQuestionIds: Set<string>,
    historyContext?: GenerationContext,
  ): RandomizableQuestionCandidate[] {
    return candidates.filter((candidate) => {
      if (seenQuestionIds.has(candidate.id)) return false;
      if (!historyContext) return true;
      if (!candidate.promptMarkdown && !candidate.stimulusTitle) return true;
      return !isTooSimilarToHistory(
        candidate.promptMarkdown ?? '',
        candidate.stimulusTitle ?? undefined,
        historyContext,
      );
    });
  }

  /**
   * Selects up to `targetCount` questions prioritizing:
   * 1) Unseen ID + structurally novel vs. full history (deduplicated within the same exam)
   * 2) Unseen ID fallback (only if tier 1 cannot fill `targetCount`)
   * 3) Seen ID last-resort fallback (only if tier 1 + tier 2 cannot fill `targetCount`)
   */
  selectForAttempt(
    candidates: RandomizableQuestionCandidate[],
    targetCount: number,
    seenQuestionIds: Set<string>,
    historyContext?: GenerationContext,
  ): SelectedAttemptItem[] {
    if (candidates.length === 0 || targetCount <= 0) {
      return [];
    }

    const tier1: RandomizableQuestionCandidate[] = [];
    const tier2: RandomizableQuestionCandidate[] = [];
    const tier3: RandomizableQuestionCandidate[] = [];

    for (const candidate of candidates) {
      if (seenQuestionIds.has(candidate.id)) {
        tier3.push(candidate);
        continue;
      }

      const similarToHistory =
        Boolean(historyContext) &&
        Boolean(candidate.promptMarkdown || candidate.stimulusTitle) &&
        isTooSimilarToHistory(
          candidate.promptMarkdown ?? '',
          candidate.stimulusTitle ?? undefined,
          historyContext,
        );

      if (similarToHistory) {
        tier2.push(candidate);
      } else {
        tier1.push(candidate);
      }
    }

    const selected: RandomizableQuestionCandidate[] = [];
    const chosenIds = new Set<string>();
    const chosenStimulusIds = new Set<string>();
    const chosenStimulusTitles: string[] = [];
    const chosenPrompts: string[] = [];
    const skippedTier1: RandomizableQuestionCandidate[] = [];
    const skippedTier2: RandomizableQuestionCandidate[] = [];

    const fillWithDedup = (
      pool: RandomizableQuestionCandidate[],
      skippedBucket: RandomizableQuestionCandidate[],
    ): void => {
      for (const group of this.shuffle(this.groupByStimulus(pool))) {
        if (selected.length >= targetCount) break;
        const stimulusId = group[0]?.stimulusId ?? null;
        const stimulusTitle = group[0]?.stimulusTitle?.trim() ?? '';

        if (
          stimulusId &&
          stimulusTitle &&
          !chosenStimulusIds.has(stimulusId) &&
          isTitleRepeated(stimulusTitle, chosenStimulusTitles)
        ) {
          skippedBucket.push(...group);
          continue;
        }

        const orderedInGroup = group.every((q) => q.stimulusId !== null)
          ? group
          : this.shuffle(group);

        let addedFromGroup = false;
        for (const question of orderedInGroup) {
          if (selected.length >= targetCount) {
            break;
          }
          if (
            question.promptMarkdown &&
            isPromptTemplateRepeated(question.promptMarkdown, chosenPrompts)
          ) {
            skippedBucket.push(question);
            continue;
          }
          selected.push(question);
          chosenIds.add(question.id);
          addedFromGroup = true;
          if (question.promptMarkdown) {
            chosenPrompts.push(question.promptMarkdown);
          }
        }

        if (addedFromGroup && stimulusId && !chosenStimulusIds.has(stimulusId)) {
          chosenStimulusIds.add(stimulusId);
          if (stimulusTitle) {
            chosenStimulusTitles.push(stimulusTitle);
          }
        }
      }
    };

    const fillRemainingRaw = (pool: RandomizableQuestionCandidate[]): void => {
      for (const group of this.shuffle(this.groupByStimulus(pool))) {
        if (selected.length >= targetCount) break;
        for (const question of group) {
          if (selected.length >= targetCount) break;
          if (chosenIds.has(question.id)) continue;
          selected.push(question);
          chosenIds.add(question.id);
        }
      }
    };

    // Pass 1 & 2: strictly prefer novel, non-cloning groups within the same exam.
    fillWithDedup(tier1, skippedTier1);
    fillWithDedup(tier2, skippedTier2);

    // Fallback passes only if strict anti-cloning could not satisfy `targetCount`.
    if (selected.length < targetCount) fillRemainingRaw(skippedTier1);
    if (selected.length < targetCount) fillRemainingRaw(skippedTier2);
    if (selected.length < targetCount) fillRemainingRaw(tier3);

    return selected.map((question) => ({
      questionId: question.id,
      optionOrder: this.shuffle(question.optionIds),
    }));
  }

  shuffleForRetry(candidates: RandomizableQuestionCandidate[]): SelectedAttemptItem[] {
    return this.shuffle(candidates).map((question) => ({
      questionId: question.id,
      optionOrder: this.shuffle(question.optionIds),
    }));
  }

  private groupByStimulus(
    candidates: RandomizableQuestionCandidate[],
  ): RandomizableQuestionCandidate[][] {
    const groups = new Map<string, RandomizableQuestionCandidate[]>();
    for (const q of candidates) {
      const groupKey = q.stimulusId ? `stim:${q.stimulusId}` : `solo:${q.id}`;
      const list = groups.get(groupKey) ?? [];
      list.push(q);
      groups.set(groupKey, list);
    }
    return [...groups.values()];
  }
}
