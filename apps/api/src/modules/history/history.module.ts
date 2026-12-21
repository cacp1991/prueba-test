import { Module } from '@nestjs/common';
import { AttemptsModule } from '../attempts/attempts.module.js';
import {
  GetHistoryUseCase,
  RetryAttemptUseCase,
} from './application/use-cases/history.use-cases.js';
import { HISTORY_REPOSITORY } from './domain/repositories/history.repository.js';
import { SupabaseHistoryAdapter } from './infrastructure/adapters/supabase-history.adapter.js';
import { HistoryController } from './presentation/controllers/history.controller.js';

@Module({
  imports: [AttemptsModule],
  controllers: [HistoryController],
  providers: [
    GetHistoryUseCase,
    RetryAttemptUseCase,
    {
      provide: HISTORY_REPOSITORY,
      useClass: SupabaseHistoryAdapter,
    },
  ],
})
export class HistoryModule {}
