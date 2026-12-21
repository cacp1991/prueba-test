import type { ExamReview, ExamSession, SaveAnswerInput } from '../models/exam-attempt.model';

export interface ExamAttemptRepository {
  startAttempt(moduleSlug: string): Promise<ExamSession>;
  getAttempt(attemptId: string): Promise<ExamSession | ExamReview>;
  saveAnswer(attemptId: string, payload: SaveAnswerInput): Promise<void>;
  submitAttempt(attemptId: string): Promise<ExamReview>;
  downloadPdf(attemptId: string): Promise<Blob>;
  retryAttempt(attemptId: string, mode: 'retry_full' | 'retry_incorrect'): Promise<ExamSession>;
}
