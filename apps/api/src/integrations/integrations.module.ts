import { Global, Module } from '@nestjs/common';
import { AI_QUESTION_GENERATOR_PORT } from './ai-generator/ai-generator.port.js';
import { AiGeneratorService } from './ai-generator/ai-generator.service.js';
import { AiEssayEvaluator } from './essay-evaluator/ai-essay.evaluator.js';
import { ESSAY_EVALUATOR_PORT } from './essay-evaluator/essay-evaluator.port.js';
import { HeuristicEssayEvaluator } from './essay-evaluator/heuristic-essay.evaluator.js';
import { ParametricQuestionGenerator } from './parametric-generator/parametric-question.generator.js';
import { PDF_REPORT_GENERATOR_PORT } from './pdf-report/pdf-report.port.js';
import { PdfKitReportGenerator } from './pdf-report/pdfkit-report.generator.js';
import { ConstitutionSourceAdapter } from './public-sources/constitution.adapter.js';
import { DatamuseEnglishSourceAdapter } from './public-sources/datamuse-english.adapter.js';
import { DatosGovSourceAdapter } from './public-sources/datos-gov.adapter.js';
import { DebateTopicsSourceAdapter } from './public-sources/debate-topics.adapter.js';
import { GutendexSourceAdapter } from './public-sources/gutendex.adapter.js';
import { OpenAlexSourceAdapter } from './public-sources/openalex.adapter.js';
import { OpenMeteoSourceAdapter } from './public-sources/open-meteo.adapter.js';
import { PublicSourcesRegistry } from './public-sources/public-sources.registry.js';
import { SoftwareStandardsSourceAdapter } from './public-sources/software-standards.adapter.js';
import { WikimediaProjectSourceAdapter } from './public-sources/wikimedia-project.adapter.js';
import { WikipediaEnSourceAdapter } from './public-sources/wikipedia-en.adapter.js';
import { WikipediaEsSourceAdapter } from './public-sources/wikipedia-es.adapter.js';
import { WorldBankSourceAdapter } from './public-sources/world-bank.adapter.js';

@Global()
@Module({
  providers: [
    ParametricQuestionGenerator,
    HeuristicEssayEvaluator,
    {
      provide: ESSAY_EVALUATOR_PORT,
      useClass: AiEssayEvaluator,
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
    WikipediaEnSourceAdapter,
    DatamuseEnglishSourceAdapter,
    OpenAlexSourceAdapter,
    GutendexSourceAdapter,
    WorldBankSourceAdapter,
    DatosGovSourceAdapter,
    OpenMeteoSourceAdapter,
    ConstitutionSourceAdapter,
    WikimediaProjectSourceAdapter,
    DebateTopicsSourceAdapter,
    SoftwareStandardsSourceAdapter,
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
