import { Inject, Injectable } from '@nestjs/common';
import type { ExamModuleDetailDto, ExamModuleSummaryDto } from '@app/shared';
import {
  EXAM_MODULES_REPOSITORY,
  type ExamModulesRepository,
} from '../../domain/repositories/exam-modules.repository.js';

@Injectable()
export class ListExamModulesUseCase {
  constructor(
    @Inject(EXAM_MODULES_REPOSITORY)
    private readonly repository: ExamModulesRepository,
  ) {}

  execute(userId?: string): Promise<ExamModuleSummaryDto[]> {
    return this.repository.listForUser(userId);
  }
}

@Injectable()
export class GetExamModuleDetailUseCase {
  constructor(
    @Inject(EXAM_MODULES_REPOSITORY)
    private readonly repository: ExamModulesRepository,
  ) {}

  execute(slug: string, userId: string): Promise<ExamModuleDetailDto> {
    return this.repository.getDetailBySlug(slug, userId);
  }
}
