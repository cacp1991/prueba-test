import type { Routes } from '@angular/router';
import { EXAM_ATTEMPT_REPOSITORY } from './application/tokens/exam.tokens';
import {
  DownloadAttemptPdfUseCase,
  GetAttemptUseCase,
  RetryFromReviewUseCase,
  SaveAnswerUseCase,
  StartAttemptUseCase,
  SubmitAttemptUseCase,
} from './application/use-cases/exam.use-cases';
import { HttpExamAttemptAdapter } from './infrastructure/adapters/http-exam-attempt.adapter';
import { ExamRunnerPage } from './presentation/pages/exam-runner.page';

const EXAM_PROVIDERS = [
  StartAttemptUseCase,
  GetAttemptUseCase,
  SaveAnswerUseCase,
  SubmitAttemptUseCase,
  DownloadAttemptPdfUseCase,
  RetryFromReviewUseCase,
  {
    provide: EXAM_ATTEMPT_REPOSITORY,
    useClass: HttpExamAttemptAdapter,
  },
];

export const EXAM_ROUTES: Routes = [
  {
    path: 'start/:slug',
    component: ExamRunnerPage,
    providers: EXAM_PROVIDERS,
  },
  {
    path: 'attempt/:attemptId',
    component: ExamRunnerPage,
    providers: EXAM_PROVIDERS,
  },
];
