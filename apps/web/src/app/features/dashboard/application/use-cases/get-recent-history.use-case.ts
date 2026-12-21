import { inject, Injectable } from '@angular/core';
import type { RecentHistorySummary } from '../../domain/models/exam-module.model';
import { EXAM_MODULES_REPOSITORY } from '../tokens/dashboard.tokens';

@Injectable()
export class GetRecentHistoryUseCase {
  private readonly repository = inject(EXAM_MODULES_REPOSITORY);

  execute(limit = 6): Promise<RecentHistorySummary> {
    return this.repository.listRecentHistory(limit);
  }
}
