import { describe, expect, it } from 'vitest';
import { HeuristicEssayEvaluator } from './heuristic-essay.evaluator.js';

describe('HeuristicEssayEvaluator', () => {
  const evaluator = new HeuristicEssayEvaluator();

  it('scores a structured argumentative essay higher than an empty or short note', () => {
    const shortResult = evaluator.evaluate('Me parece bien.', 'Prompt');
    const strongEssay = `
En la actualidad, el debate sobre el trabajo remoto divide a empresas y profesionales. Estoy de acuerdo con que el modelo remoto sea la modalidad principal en el sector digital, porque mejora la conciliación familiar y optimiza los tiempos de traslado.

En primer lugar, dado que las herramientas colaborativas permiten seguimiento por objetivos, los equipos pueden sostener altos niveles de productividad. Además, las organizaciones reducen costos operativos significativos. Sin embargo, es indispensable establecer protocolos de desconexión digital para evitar el agotamiento laboral.

Por otro lado, quienes critican esta modalidad argumentan que se debilita la cohesión del equipo. No obstante, reuniones periódicas planificadas y mentorías estructuradas mitigan dicho riesgo sin sacrificar flexibilidad.

En conclusión, por todo lo anterior, sostengo que el trabajo remoto debería consolidarse como la opción principal para las profesiones digitales, siempre acompañado de políticas claras de bienestar y comunicación efectiva.
    `.trim();

    const strongResult = evaluator.evaluate(strongEssay, 'Prompt');

    expect(strongResult.dimensions).toHaveLength(3);
    expect(strongResult.overallScore).toBeGreaterThan(shortResult.overallScore);
    expect(strongResult.paragraphCount).toBe(4);
    expect(strongResult.wordCount).toBeGreaterThan(120);
    expect(shortResult.recommendations.length).toBeGreaterThan(0);
  });
});
