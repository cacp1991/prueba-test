import { inject, Injectable } from '@angular/core';
import type { ExamModuleSummary } from '../../domain/models/exam-module.model';
import { EXAM_MODULES_REPOSITORY } from '../tokens/dashboard.tokens';

@Injectable()
export class GetExamModulesUseCase {
  private readonly repository = inject(EXAM_MODULES_REPOSITORY);

  execute(): Promise<ExamModuleSummary[]> {
    return this.repository.listModules();
  }
}
