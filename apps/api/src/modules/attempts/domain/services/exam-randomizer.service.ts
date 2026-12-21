export interface RandomizableQuestionCandidate {
  id: string;
  stimulusId: string | null;
  optionIds: string[];
}

export interface SelectedAttemptItem {
  questionId: string;
  optionOrder: string[];
}

/**
 * Pure domain service implementing Fisher-Yates shuffling, unseen-question
 * prioritization, coherent stimulus grouping, and option permutation.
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

  selectForAttempt(
    candidates: RandomizableQuestionCandidate[],
    targetCount: number,
    recentlySeenIds: Set<string>,
  ): SelectedAttemptItem[] {
    if (candidates.length === 0 || targetCount <= 0) {
      return [];
    }

    // Group questions that share a stimulus (reading/case/table) together
    const groups = new Map<string, RandomizableQuestionCandidate[]>();
    for (const q of candidates) {
      const groupKey = q.stimulusId ? `stim:${q.stimulusId}` : `solo:${q.id}`;
      const list = groups.get(groupKey) ?? [];
      list.push(q);
      groups.set(groupKey, list);
    }

    const groupList = [...groups.values()];
    const unseenGroups: RandomizableQuestionCandidate[][] = [];
    const seenGroups: RandomizableQuestionCandidate[][] = [];

    for (const group of groupList) {
      const hasUnseen = group.some((q) => !recentlySeenIds.has(q.id));
      if (hasUnseen) {
        unseenGroups.push(group);
      } else {
        seenGroups.push(group);
      }
    }

    const orderedGroups = [...this.shuffle(unseenGroups), ...this.shuffle(seenGroups)];
    const selected: RandomizableQuestionCandidate[] = [];

    // First pass: prefer unseen groups keeping stimulus items adjacent
    for (const group of orderedGroups) {
      if (selected.length >= targetCount) break;
      const orderedInGroup = group.every((q) => q.stimulusId !== null)
        ? group
        : this.shuffle(group);

      for (const question of orderedInGroup) {
        if (selected.length >= targetCount) break;
        selected.push(question);
      }
    }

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
}
