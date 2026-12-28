import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { User } from '@supabase/supabase-js';
import type { Response } from 'express';
import type { AttemptReviewDto, AttemptSessionDto } from '@app/shared';
import { CurrentUser } from '../../../../shared/infrastructure/decorators/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../../../shared/infrastructure/guards/supabase-auth.guard.js';
import {
  ExportAttemptPdfUseCase,
  GetAttemptUseCase,
  SaveAnswerUseCase,
  StartAttemptUseCase,
  SubmitAttemptUseCase,
} from '../../application/use-cases/attempts.use-cases.js';
import { SaveAnswerBodyDto, StartAttemptBodyDto } from '../dto/attempts.dto.js';

@ApiTags('Attempts')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('attempts')
export class AttemptsController {
  constructor(
    private readonly startAttemptUseCase: StartAttemptUseCase,
    private readonly getAttemptUseCase: GetAttemptUseCase,
    private readonly saveAnswerUseCase: SaveAnswerUseCase,
    private readonly submitAttemptUseCase: SubmitAttemptUseCase,
    private readonly exportAttemptPdfUseCase: ExportAttemptPdfUseCase,
  ) {}

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Start a new randomized exam attempt' })
  startAttempt(
    @CurrentUser() user: User,
    @Body() body: StartAttemptBodyDto,
  ): Promise<AttemptSessionDto> {
    return this.startAttemptUseCase.execute(user.id, body.moduleSlug, body.questionCount);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get active exam session or completed attempt review' })
  getAttempt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<AttemptSessionDto | AttemptReviewDto> {
    return this.getAttemptUseCase.execute(id, user.id);
  }

  @Patch(':id/answers')
  @ApiOperation({ summary: 'Autosave an answer or essay draft for an in-progress attempt' })
  saveAnswer(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() body: SaveAnswerBodyDto,
  ): Promise<{ saved: boolean; itemId: string }> {
    return this.saveAnswerUseCase.execute(id, user.id, body);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit and grade an attempt, returning full review and explanations' })
  submitAttempt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<AttemptReviewDto> {
    return this.submitAttemptUseCase.execute(id, user.id);
  }

  @Get(':id/pdf')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Download completed attempt report with explanations as PDF' })
  async downloadPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, buffer } = await this.exportAttemptPdfUseCase.execute(id, user.id);
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }
}
