import { Inject, Injectable } from '@nestjs/common';
import type { AttemptSessionDto, PaginatedHistoryDto } from '@app/shared';
import {
  HISTORY_REPOSITORY,
  type HistoryFilterParams,
  type HistoryRepository,
} from '../../domain/repositories/history.repository.js';

@Injectable()
export class GetHistoryUseCase {
  constructor(@Inject(HISTORY_REPOSITORY) private readonly repo: HistoryRepository) {}

  execute(userId: string, filters: HistoryFilterParams): Promise<PaginatedHistoryDto> {
    return this.repo.listHistory(userId, filters);
  }
}

@Injectable()
export class RetryAttemptUseCase {
  constructor(@Inject(HISTORY_REPOSITORY) private readonly repo: HistoryRepository) {}

  execute(
    userId: string,
    attemptId: string,
    mode: 'retry_full' | 'retry_incorrect',
  ): Promise<AttemptSessionDto> {
    return this.repo.retryAttempt(userId, attemptId, mode);
  }
}
