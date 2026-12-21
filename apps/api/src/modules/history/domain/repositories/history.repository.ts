import type { AttemptSessionDto, AttemptStatus, PaginatedHistoryDto } from '@app/shared';

export const HISTORY_REPOSITORY = Symbol('HISTORY_REPOSITORY');

export interface HistoryFilterParams {
  moduleSlug?: string;
  minScore?: number;
  maxScore?: number;
  status?: AttemptStatus;
  page: number;
  pageSize: number;
}

export interface HistoryRepository {
  listHistory(userId: string, filters: HistoryFilterParams): Promise<PaginatedHistoryDto>;
  retryAttempt(
    userId: string,
    attemptId: string,
    mode: 'retry_full' | 'retry_incorrect',
  ): Promise<AttemptSessionDto>;
}
