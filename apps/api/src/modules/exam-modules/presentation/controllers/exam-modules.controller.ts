import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@supabase/supabase-js';
import type { ExamModuleDetailDto, ExamModuleSummaryDto } from '@app/shared';
import { CurrentUser } from '../../../../shared/infrastructure/decorators/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../../../shared/infrastructure/guards/supabase-auth.guard.js';
import {
  GetExamModuleDetailUseCase,
  ListExamModulesUseCase,
} from '../../application/use-cases/exam-modules.use-cases.js';

@ApiTags('Exam Modules')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('modules')
export class ExamModulesController {
  constructor(
    private readonly listModulesUseCase: ListExamModulesUseCase,
    private readonly getModuleDetailUseCase: GetExamModuleDetailUseCase,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, max-age=30')
  @ApiOperation({ summary: 'List all 9 active Saber Pro modules with user progress stats' })
  listModules(@CurrentUser() user: User): Promise<ExamModuleSummaryDto[]> {
    return this.listModulesUseCase.execute(user.id);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get module details, competencies, and study resources' })
  getModuleDetail(
    @Param('slug') slug: string,
    @CurrentUser() user: User,
  ): Promise<ExamModuleDetailDto> {
    return this.getModuleDetailUseCase.execute(slug, user.id);
  }
}
