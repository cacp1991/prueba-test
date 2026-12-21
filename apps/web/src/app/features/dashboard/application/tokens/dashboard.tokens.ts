import { InjectionToken } from '@angular/core';
import type { ExamModulesRepository } from '../../domain/repositories/exam-modules.repository';

export const EXAM_MODULES_REPOSITORY = new InjectionToken<ExamModulesRepository>(
  'EXAM_MODULES_REPOSITORY',
);
