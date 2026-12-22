import { describe, expect, it, vi } from 'vitest';
import type { EssayEvaluationDto } from '@app/shared';
import type { AiQuestionGeneratorPort } from '../ai-generator/ai-generator.port.js';
import { AiEssayEvaluator } from './ai-essay.evaluator.js';
import { HeuristicEssayEvaluator } from './heuristic-essay.evaluator.js';

const sampleAiEval: EssayEvaluationDto = {
  overallScore: 84,
  wordCount: 999,
  paragraphCount: 99,
  dimensions: [
    {
      dimension: 'forma_expresion',
      label: 'Forma de expresión',
      score: 85,
      feedback: 'Redacción clara y precisa.',
    },
    {
      dimension: 'planteamiento_definido',
      label: 'Planteamiento definido',
      score: 86,
      feedback: 'Tesis bien sustentada con ejemplos.',
    },
    {
      dimension: 'organizacion_texto',
      label: 'Organización del texto',
      score: 80,
      feedback: 'Estructura equilibrada con conclusión.',
    },
  ],
  recommendations: ['Añadir un contraargumento breve.'],
};

describe('AiEssayEvaluator', () => {
  it('uses heuristic fallback immediately when essay has fewer than 20 words', async () => {
    const evaluateEssayWithRubric = vi.fn();
    const ai = {
      isConfigured: () => true,
      evaluateEssayWithRubric,
    } as unknown as AiQuestionGeneratorPort;

    const evaluator = new AiEssayEvaluator(new HeuristicEssayEvaluator(), ai);
    const result = await evaluator.evaluate('Texto muy corto.', '¿Pregunta detonante?');

    expect(evaluateEssayWithRubric).not.toHaveBeenCalled();
    expect(result.wordCount).toBe(3);
  });

  it('uses AI rubric evaluation and overrides wordCount/paragraphCount with exact TS counts', async () => {
    const essay =
      'Considero que la educación pública debe integrar tecnologías digitales con criterio pedagógico. Porque estas herramientas amplían el acceso al conocimiento cuando existen reglas claras.\n\nEn conclusión, regular su uso fortalece el aprendizaje crítico en todos los estudiantes.';
    const ai = {
      isConfigured: () => true,
      evaluateEssayWithRubric: vi.fn().mockResolvedValue(sampleAiEval),
    } as unknown as AiQuestionGeneratorPort;

    const evaluator = new AiEssayEvaluator(new HeuristicEssayEvaluator(), ai);
    const result = await evaluator.evaluate(essay, '¿Cómo integrar IA en educación?');

    expect(result.overallScore).toBe(84);
    expect(result.paragraphCount).toBe(2);
    expect(result.wordCount).toBeGreaterThanOrEqual(20);
  });

  it('falls back to heuristic evaluation when AI fails', async () => {
    const essay =
      'Considero que las ciudades deben equilibrar la movilidad limpia con las necesidades comerciales de cada barrio.\n\nEn conclusión, una transición gradual con transporte público eficiente beneficia a toda la comunidad.';
    const ai = {
      isConfigured: () => true,
      evaluateEssayWithRubric: vi.fn().mockRejectedValue(new Error('HTTP 503')),
    } as unknown as AiQuestionGeneratorPort;

    const evaluator = new AiEssayEvaluator(new HeuristicEssayEvaluator(), ai);
    const result = await evaluator.evaluate(essay, '¿Restringir automóviles?');

    expect(result.dimensions).toHaveLength(3);
    expect(result.wordCount).toBeGreaterThanOrEqual(20);
  });
});
