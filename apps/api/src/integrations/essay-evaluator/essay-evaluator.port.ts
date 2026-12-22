import type { EssayEvaluationDto } from '@app/shared';

export const ESSAY_EVALUATOR_PORT = Symbol('ESSAY_EVALUATOR_PORT');

export interface EssayEvaluatorPort {
  evaluate(text: string, promptMarkdown: string): Promise<EssayEvaluationDto> | EssayEvaluationDto;
}
