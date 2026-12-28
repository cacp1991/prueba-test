import type { ExamModuleDetailDto, ExamModuleSummaryDto } from '@app/shared';

export const EXAM_MODULES_REPOSITORY = Symbol('EXAM_MODULES_REPOSITORY');

export interface ExamModulesRepository {
  listForUser(userId?: string): Promise<ExamModuleSummaryDto[]>;
  getDetailBySlug(slug: string, userId: string): Promise<ExamModuleDetailDto>;
}
