import { BadRequestException, Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@supabase/supabase-js';
import type { IngestionResultDto, PublicSourceName } from '@app/shared';
import { CurrentUser } from '../../../../shared/infrastructure/decorators/current-user.decorator.js';
import { AdminRoleGuard } from '../../../../shared/infrastructure/guards/admin-role.guard.js';
import { SupabaseAuthGuard } from '../../../../shared/infrastructure/guards/supabase-auth.guard.js';
import {
  ImportContentUseCase,
  SyncPublicSourceUseCase,
} from '../../application/use-cases/content-ingestion.use-cases.js';
import {
  ImportContentBodyDto,
  SyncPublicSourceBodyDto,
} from '../dto/import-content.dto.js';

const VALID_SOURCES: PublicSourceName[] = [
  'parametric',
  'wikipedia',
  'wikipedia_en',
  'datamuse',
  'openalex',
  'gutendex',
  'worldbank',
  'datosgov',
  'openmeteo',
  'constitution',
  'wikimedia',
  'debate',
  'software_standards',
];

@ApiTags('Content Ingestion (Admin)')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard, AdminRoleGuard)
@Controller('content-ingestion')
export class ContentIngestionController {
  constructor(
    private readonly importContentUseCase: ImportContentUseCase,
    private readonly syncPublicSourceUseCase: SyncPublicSourceUseCase,
  ) {}

  @Post('import')
  @ApiOperation({ summary: 'Bulk import stimuli, questions, and study resources (admin only)' })
  importContent(
    @Body() body: ImportContentBodyDto,
    @CurrentUser() user: User,
  ): Promise<IngestionResultDto> {
    return this.importContentUseCase.execute(body, user.id);
  }

  @Post('sync/:source')
  @ApiOperation({ summary: 'Generate or ingest new items from open/parametric sources (admin only)' })
  syncSource(
    @Param('source') source: string,
    @Body() body: SyncPublicSourceBodyDto,
    @CurrentUser() user: User,
  ): Promise<IngestionResultDto> {
    if (!VALID_SOURCES.includes(source as PublicSourceName)) {
      throw new BadRequestException(
        `Unsupported source "${source}". Valid sources: ${VALID_SOURCES.join(', ')}`,
      );
    }

    return this.syncPublicSourceUseCase.execute(
      source as PublicSourceName,
      body.moduleSlug,
      body.count ?? 2,
      user.id,
    );
  }
}
