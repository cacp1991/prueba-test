import type {
  ImportContentPayloadDto,
  IngestionResultDto,
  PublicSourceName,
} from '@app/shared';

export const CONTENT_INGESTION_REPOSITORY = Symbol('CONTENT_INGESTION_REPOSITORY');

export interface ContentIngestionRepository {
  importPayload(
    payload: ImportContentPayloadDto,
    sourceName: string,
    triggeredBy: string | null,
  ): Promise<IngestionResultDto>;
  syncPublicSource(
    source: PublicSourceName,
    moduleSlug: string,
    count: number,
    triggeredBy: string | null,
  ): Promise<IngestionResultDto>;
}
