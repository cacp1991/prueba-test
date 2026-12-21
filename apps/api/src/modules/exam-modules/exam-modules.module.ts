import { Module } from '@nestjs/common';
import {
  GetExamModuleDetailUseCase,
  ListExamModulesUseCase,
} from './application/use-cases/exam-modules.use-cases.js';
import { EXAM_MODULES_REPOSITORY } from './domain/repositories/exam-modules.repository.js';
import { SupabaseExamModulesAdapter } from './infrastructure/adapters/supabase-exam-modules.adapter.js';
import { ExamModulesController } from './presentation/controllers/exam-modules.controller.js';

@Module({
  controllers: [ExamModulesController],
  providers: [
    ListExamModulesUseCase,
    GetExamModuleDetailUseCase,
    {
      provide: EXAM_MODULES_REPOSITORY,
      useClass: SupabaseExamModulesAdapter,
    },
  ],
})
export class ExamModulesModule {}
