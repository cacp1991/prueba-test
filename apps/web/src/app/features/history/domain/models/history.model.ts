import type {
  AttemptHistoryItemDto,
  AttemptSessionDto,
  AttemptStatus,
  PaginatedHistoryDto,
} from '@app/shared';

export type HistoryPageResult = PaginatedHistoryDto;
export type HistoryItem = AttemptHistoryItemDto;
export type RetrySession = AttemptSessionDto;

export interface HistoryQueryFilters {
  moduleSlug?: string;
  maxScore?: number;
  status?: AttemptStatus;
  page?: number;
  pageSize?: number;
}
