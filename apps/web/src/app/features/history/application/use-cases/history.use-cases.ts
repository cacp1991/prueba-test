import { inject, Injectable } from '@angular/core';
import type {
  HistoryPageResult,
  HistoryQueryFilters,
  RetrySession,
} from '../../domain/models/history.model';
import { HISTORY_REPOSITORY } from '../tokens/history.tokens';

@Injectable()
export class GetHistoryUseCase {
  private readonly repo = inject(HISTORY_REPOSITORY);
  execute(filters: HistoryQueryFilters): Promise<HistoryPageResult> {
    return this.repo.listHistory(filters);
  }
}

@Injectable()
export class RetryHistoryAttemptUseCase {
  private readonly repo = inject(HISTORY_REPOSITORY);
  execute(attemptId: string, mode: 'retry_full' | 'retry_incorrect'): Promise<RetrySession> {
    return this.repo.retryAttempt(attemptId, mode);
  }
}

@Injectable()
export class DownloadHistoryPdfUseCase {
  private readonly repo = inject(HISTORY_REPOSITORY);
  execute(attemptId: string): Promise<Blob> {
    return this.repo.downloadPdf(attemptId);
  }
}
