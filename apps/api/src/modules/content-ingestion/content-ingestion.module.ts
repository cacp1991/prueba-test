import { Module } from '@nestjs/common';
import {
  ImportContentUseCase,
  SyncPublicSourceUseCase,
} from './application/use-cases/content-ingestion.use-cases.js';
import { CONTENT_INGESTION_REPOSITORY } from './domain/repositories/content-ingestion.repository.js';
import { SupabaseIngestionAdapter } from './infrastructure/adapters/supabase-ingestion.adapter.js';
import { ContentIngestionController } from './presentation/controllers/content-ingestion.controller.js';

@Module({
  controllers: [ContentIngestionController],
  providers: [
    ImportContentUseCase,
    SyncPublicSourceUseCase,
    {
      provide: CONTENT_INGESTION_REPOSITORY,
      useClass: SupabaseIngestionAdapter,
    },
  ],
  exports: [CONTENT_INGESTION_REPOSITORY],
})
export class ContentIngestionModule {}
