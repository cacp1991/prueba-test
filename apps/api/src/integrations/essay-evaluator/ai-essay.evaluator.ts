import { Inject, Injectable, Logger } from '@nestjs/common';
import type { EssayEvaluationDto } from '@app/shared';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import type { EssayEvaluatorPort } from './essay-evaluator.port.js';
import { HeuristicEssayEvaluator } from './heuristic-essay.evaluator.js';

/**
 * Evaluador de ensayos con doble llamada IA (rúbrica Saber Pro) y respaldo
 * determinístico heurístico automático cuando el texto es muy corto o la IA falla.
 */
@Injectable()
export class AiEssayEvaluator implements EssayEvaluatorPort {
  private readonly logger = new Logger(AiEssayEvaluator.name);

  constructor(
    private readonly heuristic: HeuristicEssayEvaluator,
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async evaluate(rawText: string, promptMarkdown: string): Promise<EssayEvaluationDto> {
    const trimmed = rawText.trim();
    const wordCount = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;

    if (wordCount < 20 || !this.aiGenerator.isConfigured()) {
      return this.heuristic.evaluate(rawText, promptMarkdown);
    }

    try {
      const result = await this.aiGenerator.evaluateEssayWithRubric(trimmed, promptMarkdown);
      const paragraphCount = trimmed
        .split(/\n{2,}|\r\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean).length;
      return {
        ...result,
        wordCount,
        paragraphCount,
      };
    } catch (err) {
      this.logger.warn(
        `AI essay evaluation failed, falling back to heuristic rubric: ${err instanceof Error ? err.message : String(err)}`,
      );
      return this.heuristic.evaluate(rawText, promptMarkdown);
    }
  }
}
