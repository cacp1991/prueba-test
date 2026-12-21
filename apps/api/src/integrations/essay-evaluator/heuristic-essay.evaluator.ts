import { Injectable } from '@nestjs/common';
import type { EssayDimensionScoreDto, EssayEvaluationDto } from '@app/shared';
import type { EssayEvaluatorPort } from './essay-evaluator.port.js';

const STANCE_MARKERS = [
  'estoy de acuerdo',
  'no estoy de acuerdo',
  'considero que',
  'en mi opinión',
  'sostengo que',
  'defiendo que',
  'a favor',
  'en contra',
  'sin embargo',
  'tesis',
  'postura',
];

const ARGUMENT_CONNECTORS = [
  'porque',
  'ya que',
  'dado que',
  'puesto que',
  'debido a',
  'por consiguiente',
  'por lo tanto',
  'en consecuencia',
  'además',
  'asimismo',
  'no obstante',
  'sin embargo',
  'por otro lado',
  'en primer lugar',
  'en segundo lugar',
  'finalmente',
  'en conclusión',
  'por todo lo anterior',
];

@Injectable()
export class HeuristicEssayEvaluator implements EssayEvaluatorPort {
  evaluate(rawText: string, _promptMarkdown: string): EssayEvaluationDto {
    const text = rawText.trim();
    const lower = text.toLowerCase();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const paragraphs = text
      ? text
          .split(/\n{2,}|\r\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [];
    const paragraphCount = paragraphs.length;
    const sentences = text
      ? text
          .split(/[.!?]+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 3)
      : [];

    const uniqueWords = new Set(
      words.map((w) => w.toLowerCase().replace(/[^a-záéíóúüñ]/gi, '')).filter(Boolean),
    );
    const lexicalDiversity = wordCount > 0 ? uniqueWords.size / wordCount : 0;

    // 1. Forma de expresión (legibilidad, longitud, puntuación, diversidad léxica)
    const lengthFactor = Math.min(1, wordCount / 220);
    const sentencePunctuationRatio =
      sentences.length > 0 && wordCount > 0
        ? Math.min(1, sentences.length / Math.max(1, wordCount / 24))
        : 0;
    const startsWithCapital = text ? /^[A-ZÁÉÍÓÚÜÑ]/.test(text) : false;
    const formaScore = Math.round(
      Math.min(
        100,
        lengthFactor * 45 +
          Math.min(1, lexicalDiversity / 0.58) * 30 +
          sentencePunctuationRatio * 15 +
          (startsWithCapital ? 10 : 0),
      ),
    );

    // 2. Planteamiento definido (postura + conectores argumentativos)
    const stanceHits = STANCE_MARKERS.filter((m) => lower.includes(m)).length;
    const connectorHits = ARGUMENT_CONNECTORS.filter((c) => lower.includes(c)).length;
    const planteamientoScore = Math.round(
      Math.min(
        100,
        Math.min(1, stanceHits / 2) * 40 +
          Math.min(1, connectorHits / 4) * 40 +
          lengthFactor * 20,
      ),
    );

    // 3. Organización del texto (introducción, desarrollo y conclusión)
    const hasConclusionMarker =
      lower.includes('en conclusión') ||
      lower.includes('por lo tanto') ||
      lower.includes('por todo lo anterior') ||
      lower.includes('finalmente');
    const paragraphScore = Math.min(1, paragraphCount / 3) * 55;
    const structureConnectors = Math.min(1, connectorHits / 3) * 25;
    const conclusionScore = hasConclusionMarker ? 20 : 5;
    const organizacionScore = Math.round(
      Math.min(100, wordCount === 0 ? 0 : paragraphScore + structureConnectors + conclusionScore),
    );

    const overallScore = Math.round(
      formaScore * 0.3 + planteamientoScore * 0.4 + organizacionScore * 0.3,
    );

    const dimensions: EssayDimensionScoreDto[] = [
      {
        dimension: 'forma_expresion',
        label: 'Forma de expresión',
        score: formaScore,
        feedback:
          formaScore >= 75
            ? 'Buena legibilidad, puntuación y variedad léxica.'
            : 'Refuerza la puntuación entre oraciones, revisa tildes/mayúsculas y amplía el vocabulario.',
      },
      {
        dimension: 'planteamiento_definido',
        label: 'Planteamiento definido',
        score: planteamientoScore,
        feedback:
          planteamientoScore >= 75
            ? 'Se identifica una postura clara respaldada con marcadores argumentativos.'
            : 'Enuncia explícitamente tu postura frente a la pregunta y justifícala con conectores causales o adversativos.',
      },
      {
        dimension: 'organizacion_texto',
        label: 'Organización del texto',
        score: organizacionScore,
        feedback:
          organizacionScore >= 75
            ? 'Estructura reconocible en párrafos coherentes con cierre claro.'
            : 'Divide el ensayo en al menos 3 párrafos (introducción, desarrollo y conclusión explícita).',
      },
    ];

    const recommendations: string[] = [];
    if (wordCount < 200) {
      recommendations.push(
        `Tu texto tiene ${wordCount} palabras. Procura alcanzar al menos 200 palabras para desarrollar mejor tus argumentos.`,
      );
    }
    if (paragraphCount < 3) {
      recommendations.push(
        'Separa tus ideas en mínimo 3 párrafos: introducción (tesis), desarrollo (razones) y conclusión.',
      );
    }
    if (stanceHits === 0) {
      recommendations.push(
        'Incluye una frase directa de postura (ej. "Estoy de acuerdo porque..." o "No considero adecuado que...").',
      );
    }
    if (connectorHits < 3) {
      recommendations.push(
        'Usa más conectores lógicos (sin embargo, por lo tanto, dado que, en consecuencia) para cohesionar ideas.',
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        'Excelente estructura base. Como siguiente paso, valida posibles contraargumentos para fortalecer tu ensayo.',
      );
    }

    return {
      overallScore,
      wordCount,
      paragraphCount,
      dimensions,
      recommendations,
    };
  }
}
