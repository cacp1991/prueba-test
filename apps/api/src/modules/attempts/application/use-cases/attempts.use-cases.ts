import { Inject, Injectable } from '@nestjs/common';
import type { AttemptReviewDto, AttemptSessionDto, SaveAnswerRequestDto } from '@app/shared';
import {
  PDF_REPORT_GENERATOR_PORT,
  type PdfReportGeneratorPort,
} from '../../../../integrations/pdf-report/pdf-report.port.js';
import {
  ATTEMPTS_REPOSITORY,
  type AttemptsRepository,
} from '../../domain/repositories/attempt.repository.js';

@Injectable()
export class StartAttemptUseCase {
  constructor(@Inject(ATTEMPTS_REPOSITORY) private readonly repo: AttemptsRepository) {}

  execute(userId: string, moduleSlug: string, questionCount?: number): Promise<AttemptSessionDto> {
    return this.repo.startRandomAttempt(userId, moduleSlug, questionCount);
  }
}

@Injectable()
export class GetAttemptUseCase {
  constructor(@Inject(ATTEMPTS_REPOSITORY) private readonly repo: AttemptsRepository) {}

  execute(attemptId: string, userId: string): Promise<AttemptSessionDto | AttemptReviewDto> {
    return this.repo.getAttempt(attemptId, userId);
  }
}

@Injectable()
export class SaveAnswerUseCase {
  constructor(@Inject(ATTEMPTS_REPOSITORY) private readonly repo: AttemptsRepository) {}

  execute(
    attemptId: string,
    userId: string,
    payload: SaveAnswerRequestDto,
  ): Promise<{ saved: boolean; itemId: string }> {
    return this.repo.saveAnswer(attemptId, userId, payload);
  }
}

@Injectable()
export class SubmitAttemptUseCase {
  constructor(@Inject(ATTEMPTS_REPOSITORY) private readonly repo: AttemptsRepository) {}

  execute(attemptId: string, userId: string): Promise<AttemptReviewDto> {
    return this.repo.submitAttempt(attemptId, userId);
  }
}

@Injectable()
export class ExportAttemptPdfUseCase {
  constructor(
    @Inject(ATTEMPTS_REPOSITORY) private readonly repo: AttemptsRepository,
    @Inject(PDF_REPORT_GENERATOR_PORT) private readonly pdfGenerator: PdfReportGeneratorPort,
  ) {}

  async execute(
    attemptId: string,
    userId: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const payload = await this.repo.getPdfPayload(attemptId, userId);
    const buffer = await this.pdfGenerator.generateAttemptReport(
      payload.review,
      payload.studentName,
    );
    return {
      filename: payload.filename,
      buffer,
    };
  }
}
