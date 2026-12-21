import { Module } from '@nestjs/common';
import { ContentIngestionModule } from '../content-ingestion/content-ingestion.module.js';
import {
  ExportAttemptPdfUseCase,
  GetAttemptUseCase,
  SaveAnswerUseCase,
  StartAttemptUseCase,
  SubmitAttemptUseCase,
} from './application/use-cases/attempts.use-cases.js';
import { ATTEMPTS_REPOSITORY } from './domain/repositories/attempt.repository.js';
import { SupabaseAttemptsAdapter } from './infrastructure/adapters/supabase-attempt.adapter.js';
import { AttemptsController } from './presentation/controllers/attempts.controller.js';

@Module({
  imports: [ContentIngestionModule],
  controllers: [AttemptsController],
  providers: [
    StartAttemptUseCase,
    GetAttemptUseCase,
    SaveAnswerUseCase,
    SubmitAttemptUseCase,
    ExportAttemptPdfUseCase,
    {
      provide: ATTEMPTS_REPOSITORY,
      useClass: SupabaseAttemptsAdapter,
    },
  ],
  exports: [ATTEMPTS_REPOSITORY],
})
export class AttemptsModule {}
