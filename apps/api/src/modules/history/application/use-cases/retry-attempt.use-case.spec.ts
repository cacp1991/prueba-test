import { describe, expect, it, vi } from 'vitest';
import type { AttemptSessionDto } from '@app/shared';
import { RetryAttemptUseCase } from './history.use-cases.js';

describe('RetryAttemptUseCase', () => {
  it('delegates retry_incorrect mode cleanly to repository', async () => {
    const session: AttemptSessionDto = {
      id: 'new-attempt',
      moduleId: 'mod-1',
      moduleSlug: 'lectura-critica',
      moduleName: 'Lectura Crítica',
      supportsEssay: false,
      parentAttemptId: 'orig-attempt',
      mode: 'retry_incorrect',
      status: 'in_progress',
      totalQuestions: 2,
      durationSeconds: 0,
      timeLimitSeconds: 300,
      startedAt: new Date().toISOString(),
      questions: [],
    };

    const retryAttempt = vi.fn().mockResolvedValue(session);
    const useCase = new RetryAttemptUseCase({
      listHistory: vi.fn(),
      retryAttempt,
    });

    const result = await useCase.execute('user-1', 'orig-attempt', 'retry_incorrect');

    expect(retryAttempt).toHaveBeenCalledWith('user-1', 'orig-attempt', 'retry_incorrect');
    expect(result.parentAttemptId).toBe('orig-attempt');
    expect(result.mode).toBe('retry_incorrect');
  });

  it('delegates retry_full mode cleanly for unfinished or expired attempts', async () => {
    const session: AttemptSessionDto = {
      id: 'new-attempt-full',
      moduleId: 'mod-1',
      moduleSlug: 'lectura-critica',
      moduleName: 'Lectura Crítica',
      moduleCategory: 'generic',
      supportsEssay: false,
      parentAttemptId: 'unfinished-attempt',
      mode: 'retry_full',
      status: 'in_progress',
      totalQuestions: 10,
      durationSeconds: 0,
      timeLimitSeconds: 3600,
      startedAt: new Date().toISOString(),
      questions: [],
    };

    const retryAttempt = vi.fn().mockResolvedValue(session);
    const useCase = new RetryAttemptUseCase({
      listHistory: vi.fn(),
      retryAttempt,
    });

    const result = await useCase.execute('user-1', 'unfinished-attempt', 'retry_full');

    expect(retryAttempt).toHaveBeenCalledWith('user-1', 'unfinished-attempt', 'retry_full');
    expect(result.parentAttemptId).toBe('unfinished-attempt');
    expect(result.mode).toBe('retry_full');
  });
});
