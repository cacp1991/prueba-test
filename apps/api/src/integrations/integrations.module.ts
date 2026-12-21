import { Global, Module } from '@nestjs/common';
import { ESSAY_EVALUATOR_PORT } from './essay-evaluator/essay-evaluator.port.js';
import { HeuristicEssayEvaluator } from './essay-evaluator/heuristic-essay.evaluator.js';
import { ParametricQuestionGenerator } from './parametric-generator/parametric-question.generator.js';
import { PDF_REPORT_GENERATOR_PORT } from './pdf-report/pdf-report.port.js';
import { PdfKitReportGenerator } from './pdf-report/pdfkit-report.generator.js';
import { DatamuseEnglishSourceAdapter } from './public-sources/datamuse-english.adapter.js';
import { OpenAlexSourceAdapter } from './public-sources/openalex.adapter.js';
import { PublicSourcesRegistry } from './public-sources/public-sources.registry.js';
import { WikipediaEsSourceAdapter } from './public-sources/wikipedia-es.adapter.js';

@Global()
@Module({
  providers: [
    ParametricQuestionGenerator,
    {
      provide: ESSAY_EVALUATOR_PORT,
      useClass: HeuristicEssayEvaluator,
    },
    {
      provide: PDF_REPORT_GENERATOR_PORT,
      useClass: PdfKitReportGenerator,
    },
    WikipediaEsSourceAdapter,
    DatamuseEnglishSourceAdapter,
    OpenAlexSourceAdapter,
    PublicSourcesRegistry,
  ],
  exports: [
    ParametricQuestionGenerator,
    ESSAY_EVALUATOR_PORT,
    PDF_REPORT_GENERATOR_PORT,
    PublicSourcesRegistry,
  ],
})
export class IntegrationsModule {}
