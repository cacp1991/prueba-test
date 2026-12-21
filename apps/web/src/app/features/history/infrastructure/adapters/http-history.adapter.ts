import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApiResponse, AttemptSessionDto, PaginatedHistoryDto } from '@app/shared';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../../../../core/config/app-config.token';
import type {
  HistoryPageResult,
  HistoryQueryFilters,
  RetrySession,
} from '../../domain/models/history.model';
import type { HistoryRepository } from '../../domain/repositories/history.repository';

@Injectable()
export class HttpHistoryAdapter implements HistoryRepository {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  async listHistory(filters: HistoryQueryFilters): Promise<HistoryPageResult> {
    let params = new HttpParams();
    if (filters.moduleSlug) params = params.set('moduleSlug', filters.moduleSlug);
    if (filters.maxScore !== undefined) params = params.set('maxScore', String(filters.maxScore));
    if (filters.status) params = params.set('status', filters.status);
    if (filters.page) params = params.set('page', String(filters.page));
    if (filters.pageSize) params = params.set('pageSize', String(filters.pageSize));

    const res = await firstValueFrom(
      this.http.get<ApiResponse<PaginatedHistoryDto>>(`${this.config.apiBaseUrl}/history`, {
        params,
      }),
    );
    return res.data;
  }

  async retryAttempt(
    attemptId: string,
    mode: 'retry_full' | 'retry_incorrect',
  ): Promise<RetrySession> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<AttemptSessionDto>>(
        `${this.config.apiBaseUrl}/history/${attemptId}/retry`,
        { mode },
      ),
    );
    return res.data;
  }

  downloadPdf(attemptId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.config.apiBaseUrl}/attempts/${attemptId}/pdf`, {
        responseType: 'blob',
      }),
    );
  }
}
