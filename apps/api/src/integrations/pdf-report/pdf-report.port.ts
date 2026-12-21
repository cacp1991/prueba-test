import type { AttemptReviewDto } from '@app/shared';

export const PDF_REPORT_GENERATOR_PORT = Symbol('PDF_REPORT_GENERATOR_PORT');

export interface PdfReportGeneratorPort {
  generateAttemptReport(review: AttemptReviewDto, studentName: string): Promise<Buffer>;
}
