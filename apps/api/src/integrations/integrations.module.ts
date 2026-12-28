import { Global, Module } from '@nestjs/common';
import { AI_QUESTION_GENERATOR_PORT } from './ai-generator/ai-generator.port.js';
import { AiGeneratorService } from './ai-generator/ai-generator.service.js';
import { ESSAY_EVALUATOR_PORT } from './essay-evaluator/essay-evaluator.port.js';
import { HeuristicEssayEvaluator } from './essay-evaluator/heuristic-essay.evaluator.js';
import { ParametricQuestionGenerator } from './parametric-generator/parametric-question.generator.js';
import { PDF_REPORT_GENERATOR_PORT } from './pdf-report/pdf-report.port.js';
import { PdfKitReportGenerator } from './pdf-report/pdfkit-report.generator.js';
import { AiExpertSourceAdapter } from './public-sources/ai-expert.adapter.js';
import { DatamuseEnglishSourceAdapter } from './public-sources/datamuse-english.adapter.js';
import { DatosGovSourceAdapter } from './public-sources/datos-gov.adapter.js';
import { GutendexSourceAdapter } from './public-sources/gutendex.adapter.js';
import { OpenAlexSourceAdapter } from './public-sources/openalex.adapter.js';
import { OpenMeteoSourceAdapter } from './public-sources/open-meteo.adapter.js';
import { PublicSourcesRegistry } from './public-sources/public-sources.registry.js';
import { WikipediaEsSourceAdapter } from './public-sources/wikipedia-es.adapter.js';
import { WorldBankSourceAdapter } from './public-sources/world-bank.adapter.js';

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
    {
      provide: AI_QUESTION_GENERATOR_PORT,
      useClass: AiGeneratorService,
    },
    WikipediaEsSourceAdapter,
    DatamuseEnglishSourceAdapter,
    OpenAlexSourceAdapter,
    GutendexSourceAdapter,
    WorldBankSourceAdapter,
    DatosGovSourceAdapter,
    OpenMeteoSourceAdapter,
    AiExpertSourceAdapter,
    PublicSourcesRegistry,
  ],
  exports: [
    ParametricQuestionGenerator,
    ESSAY_EVALUATOR_PORT,
    PDF_REPORT_GENERATOR_PORT,
    AI_QUESTION_GENERATOR_PORT,
    PublicSourcesRegistry,
  ],
})
export class IntegrationsModule {}
