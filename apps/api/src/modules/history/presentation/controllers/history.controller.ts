import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@supabase/supabase-js';
import type { AttemptSessionDto, PaginatedHistoryDto } from '@app/shared';
import { CurrentUser } from '../../../../shared/infrastructure/decorators/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../../../shared/infrastructure/guards/supabase-auth.guard.js';
import {
  GetHistoryUseCase,
  RetryAttemptUseCase,
} from '../../application/use-cases/history.use-cases.js';
import { HistoryQueryDto, RetryAttemptBodyDto } from '../dto/history.dto.js';

@ApiTags('History')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('history')
export class HistoryController {
  constructor(
    private readonly getHistoryUseCase: GetHistoryUseCase,
    private readonly retryAttemptUseCase: RetryAttemptUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List paginated exam history with score filters and overview KPIs' })
  listHistory(
    @CurrentUser() user: User,
    @Query() query: HistoryQueryDto,
  ): Promise<PaginatedHistoryDto> {
    return this.getHistoryUseCase.execute(user.id, {
      moduleSlug: query.moduleSlug,
      minScore: query.minScore,
      maxScore: query.maxScore,
      status: query.status,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 10,
    });
  }

  @Post(':attemptId/retry')
  @ApiOperation({ summary: 'Create a linked retry attempt (full exam or incorrect questions only)' })
  retryAttempt(
    @CurrentUser() user: User,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() body: RetryAttemptBodyDto,
  ): Promise<AttemptSessionDto> {
    return this.retryAttemptUseCase.execute(user.id, attemptId, body.mode);
  }
}
