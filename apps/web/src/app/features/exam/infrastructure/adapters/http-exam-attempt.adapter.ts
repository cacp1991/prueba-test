import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApiResponse, AttemptReviewDto, AttemptSessionDto } from '@app/shared';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../../../../core/config/app-config.token';
import type {
  ExamReview,
  ExamSession,
  SaveAnswerInput,
} from '../../domain/models/exam-attempt.model';
import type { ExamAttemptRepository } from '../../domain/repositories/exam-attempt.repository';

@Injectable()
export class HttpExamAttemptAdapter implements ExamAttemptRepository {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  async startAttempt(moduleSlug: string): Promise<ExamSession> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<AttemptSessionDto>>(`${this.config.apiBaseUrl}/attempts`, {
        moduleSlug,
      }),
    );
    return res.data;
  }

  async getAttempt(attemptId: string): Promise<ExamSession | ExamReview> {
    const res = await firstValueFrom(
      this.http.get<ApiResponse<AttemptSessionDto | AttemptReviewDto>>(
        `${this.config.apiBaseUrl}/attempts/${attemptId}`,
      ),
    );
    return res.data;
  }

  async saveAnswer(attemptId: string, payload: SaveAnswerInput): Promise<void> {
    await firstValueFrom(
      this.http.patch(`${this.config.apiBaseUrl}/attempts/${attemptId}/answers`, payload),
    );
  }

  async submitAttempt(attemptId: string): Promise<ExamReview> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<AttemptReviewDto>>(
        `${this.config.apiBaseUrl}/attempts/${attemptId}/submit`,
        {},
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

  async retryAttempt(
    attemptId: string,
    mode: 'retry_full' | 'retry_incorrect',
  ): Promise<ExamSession> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<AttemptSessionDto>>(
        `${this.config.apiBaseUrl}/history/${attemptId}/retry`,
        { mode },
      ),
    );
    return res.data;
  }
}
