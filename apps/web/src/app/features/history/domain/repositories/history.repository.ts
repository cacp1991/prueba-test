import type {
  HistoryPageResult,
  HistoryQueryFilters,
  RetrySession,
} from '../models/history.model';

export interface HistoryRepository {
  listHistory(filters: HistoryQueryFilters): Promise<HistoryPageResult>;
  retryAttempt(attemptId: string, mode: 'retry_full' | 'retry_incorrect'): Promise<RetrySession>;
  downloadPdf(attemptId: string): Promise<Blob>;
}
