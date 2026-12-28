import type {
  ImportContentPayloadDto,
  IngestionResultDto,
  PublicSourceName,
} from '@app/shared';
import type { GenerationContext } from '../../../../integrations/ai-generator/question-similarity.util.js';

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
    context?: GenerationContext,
  ): Promise<IngestionResultDto>;
}
