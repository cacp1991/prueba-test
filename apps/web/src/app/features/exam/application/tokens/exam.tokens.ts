import { InjectionToken } from '@angular/core';
import type { ExamAttemptRepository } from '../../domain/repositories/exam-attempt.repository';

export const EXAM_ATTEMPT_REPOSITORY = new InjectionToken<ExamAttemptRepository>(
  'EXAM_ATTEMPT_REPOSITORY',
);
