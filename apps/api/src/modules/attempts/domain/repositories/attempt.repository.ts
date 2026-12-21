import type {
  AttemptReviewDto,
  AttemptSessionDto,
  SaveAnswerRequestDto,
} from '@app/shared';

export const ATTEMPTS_REPOSITORY = Symbol('ATTEMPTS_REPOSITORY');

export interface AttemptPdfPayload {
  filename: string;
  review: AttemptReviewDto;
  studentName: string;
}

export interface AttemptsRepository {
  startRandomAttempt(
    userId: string,
    moduleSlug: string,
    requestedCount?: number,
  ): Promise<AttemptSessionDto>;
  getAttempt(attemptId: string, userId: string): Promise<AttemptSessionDto | AttemptReviewDto>;
  saveAnswer(
    attemptId: string,
    userId: string,
    payload: SaveAnswerRequestDto,
  ): Promise<{ saved: boolean; itemId: string }>;
  submitAttempt(attemptId: string, userId: string): Promise<AttemptReviewDto>;
  getPdfPayload(attemptId: string, userId: string): Promise<AttemptPdfPayload>;
}
