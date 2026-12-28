import type { ExamModuleSummary, RecentHistorySummary } from '../models/exam-module.model';

export interface ExamModulesRepository {
  listModules(): Promise<ExamModuleSummary[]>;
  listRecentHistory(limit: number): Promise<RecentHistorySummary>;
}
