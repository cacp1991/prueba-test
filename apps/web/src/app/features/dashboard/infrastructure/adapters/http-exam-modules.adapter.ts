import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApiResponse, ExamModuleSummaryDto, PaginatedHistoryDto } from '@app/shared';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../../../../core/config/app-config.token';
import type {
  ExamModuleSummary,
  RecentHistorySummary,
} from '../../domain/models/exam-module.model';
import type { ExamModulesRepository } from '../../domain/repositories/exam-modules.repository';

@Injectable()
export class HttpExamModulesAdapter implements ExamModulesRepository {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  async listModules(): Promise<ExamModuleSummary[]> {
    const response = await firstValueFrom(
      this.http.get<ApiResponse<ExamModuleSummaryDto[]>>(`${this.config.apiBaseUrl}/modules`),
    );
    return response.data;
  }

  async listRecentHistory(limit: number): Promise<RecentHistorySummary> {
    const params = new HttpParams().set('page', '1').set('pageSize', String(limit));
    const response = await firstValueFrom(
      this.http.get<ApiResponse<PaginatedHistoryDto>>(`${this.config.apiBaseUrl}/history`, {
        params,
      }),
    );
    return response.data;
  }
}
