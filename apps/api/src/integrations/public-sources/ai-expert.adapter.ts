import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
  type GenerationContext,
} from '../ai-generator/ai-generator.port.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

/**
 * Adaptador de Capa 1/2 que delega al generador experto por módulo (los 9 módulos activos).
 * Exige español por defecto (excepto Inglés), vigencia <= 2 años, contextos de universidades,
 * institutos tecnológicos y bootcamps, y exclusión del último intento del usuario.
 */
@Injectable()
export class AiExpertSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'ai_expert' as const;
  private readonly logger = new Logger(AiExpertSourceAdapter.name);

  constructor(
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(
    moduleSlug: string,
    count: number,
    context?: GenerationContext,
  ): Promise<GeneratedContentBatch> {
    if (!this.aiGenerator.isConfigured()) {
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }

    try {
      const generated = await this.aiGenerator.generateExpertModuleQuestions(
        moduleSlug,
        count,
        context,
      );
      this.logger.log(
        `AiExpert generated ${generated.questions.length} item(s) for ${moduleSlug} (${generated.provider}).`,
      );
      return {
        source: this.sourceName,
        stimuli: generated.stimuli,
        questions: generated.questions,
        resources: [],
      };
    } catch (err) {
      this.logger.warn(
        `AiExpert generation failed for ${moduleSlug}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { source: this.sourceName, stimuli: [], questions: [], resources: [] };
    }
  }
}
