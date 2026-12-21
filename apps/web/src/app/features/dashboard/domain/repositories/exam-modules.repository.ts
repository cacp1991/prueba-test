import type { ExamModuleSummary } from '../models/exam-module.model';

export interface ExamModulesRepository {
  listModules(): Promise<ExamModuleSummary[]>;
}
