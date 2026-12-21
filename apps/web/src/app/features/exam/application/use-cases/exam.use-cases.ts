import { inject, Injectable } from '@angular/core';
import type { ExamReview, ExamSession, SaveAnswerInput } from '../../domain/models/exam-attempt.model';
import { EXAM_ATTEMPT_REPOSITORY } from '../tokens/exam.tokens';

@Injectable()
export class StartAttemptUseCase {
  private readonly repo = inject(EXAM_ATTEMPT_REPOSITORY);
  execute(moduleSlug: string): Promise<ExamSession> {
    return this.repo.startAttempt(moduleSlug);
  }
}

@Injectable()
export class GetAttemptUseCase {
  private readonly repo = inject(EXAM_ATTEMPT_REPOSITORY);
  execute(attemptId: string): Promise<ExamSession | ExamReview> {
    return this.repo.getAttempt(attemptId);
  }
}

@Injectable()
export class SaveAnswerUseCase {
  private readonly repo = inject(EXAM_ATTEMPT_REPOSITORY);
  execute(attemptId: string, payload: SaveAnswerInput): Promise<void> {
    return this.repo.saveAnswer(attemptId, payload);
  }
}

@Injectable()
export class SubmitAttemptUseCase {
  private readonly repo = inject(EXAM_ATTEMPT_REPOSITORY);
  execute(attemptId: string): Promise<ExamReview> {
    return this.repo.submitAttempt(attemptId);
  }
}

@Injectable()
export class DownloadAttemptPdfUseCase {
  private readonly repo = inject(EXAM_ATTEMPT_REPOSITORY);
  execute(attemptId: string): Promise<Blob> {
    return this.repo.downloadPdf(attemptId);
  }
}

@Injectable()
export class RetryFromReviewUseCase {
  private readonly repo = inject(EXAM_ATTEMPT_REPOSITORY);
  execute(attemptId: string, mode: 'retry_full' | 'retry_incorrect'): Promise<ExamSession> {
    return this.repo.retryAttempt(attemptId, mode);
  }
}
