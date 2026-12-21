import { Inject, Injectable } from '@nestjs/common';
import type {
  ImportContentPayloadDto,
  IngestionResultDto,
  PublicSourceName,
} from '@app/shared';
import {
  CONTENT_INGESTION_REPOSITORY,
  type ContentIngestionRepository,
} from '../../domain/repositories/content-ingestion.repository.js';

@Injectable()
export class ImportContentUseCase {
  constructor(
    @Inject(CONTENT_INGESTION_REPOSITORY)
    private readonly repository: ContentIngestionRepository,
  ) {}

  execute(payload: ImportContentPayloadDto, triggeredBy: string | null): Promise<IngestionResultDto> {
    return this.repository.importPayload(payload, 'json_upload', triggeredBy);
  }
}

@Injectable()
export class SyncPublicSourceUseCase {
  constructor(
    @Inject(CONTENT_INGESTION_REPOSITORY)
    private readonly repository: ContentIngestionRepository,
  ) {}

  execute(
    source: PublicSourceName,
    moduleSlug: string,
    count: number,
    triggeredBy: string | null,
  ): Promise<IngestionResultDto> {
    return this.repository.syncPublicSource(source, moduleSlug, count, triggeredBy);
  }
}
