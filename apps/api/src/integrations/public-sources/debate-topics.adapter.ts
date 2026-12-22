import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface DebateTopic {
  title: string;
  context: string;
  fallbackPrompt: string;
}

const DEBATE_TOPICS: readonly DebateTopic[] = [
  {
    title: 'Regulación de la inteligencia artificial en la educación superior',
    context:
      'Algunas universidades prohíben el uso de herramientas de IA generativa en evaluaciones escritas para preservar la autoría y el pensamiento crítico; otras promueven su integración supervisada como competencia profesional indispensable.',
    fallbackPrompt:
      '¿Deben las universidades prohibir o integrar de manera regulada el uso de herramientas de inteligencia artificial generativa en la formación académica? Argumenta tu postura.',
  },
  {
    title: 'Restricción del vehículo particular en centros urbanos',
    context:
      'Diversas ciudades latinoamericanas plantean ampliar zonas peatonales y restringir el automóvil privado para reducir emisiones y congestión. Comerciantes y algunos residentes expresan preocupación por el acceso y los costos de transporte.',
    fallbackPrompt:
      '¿Es conveniente restringir el uso del automóvil particular en los centros urbanos aunque genere resistencias económicas a corto plazo? Sustenta tu posición con argumentos.',
  },
  {
    title: 'Jornada laboral de cuatro días en sectores tecnológicos',
    context:
      'Organizaciones que probaron semanas laborales más cortas reportan mejor bienestar y menor rotación; críticos señalan que no es viable en todas las industrias y podría afectar la productividad o los costos operativos.',
    fallbackPrompt:
      '¿Consideras que la reducción de la jornada laboral a cuatro días mejora la productividad y el bienestar social de manera sostenible? Defiende tu tesis.',
  },
  {
    title: 'Telemedicina y acceso a la salud en zonas rurales',
    context:
      'La atención médica remota amplía cobertura en municipios apartados y reduce tiempos de espera. Sin embargo, persisten brechas de conectividad y limitaciones en el diagnóstico físico presencial.',
    fallbackPrompt:
      '¿En qué medida la telemedicina puede garantizar una atención de salud equitativa en las regiones rurales? Plantea y argumenta tu postura.',
  },
  {
    title: 'Minería de transición energética y protección de ecosistemas',
    context:
      'La transición hacia energías renovables requiere mayores cantidades de minerales como cobre y litio. Mientras algunos defienden acelerar su extracción para descarbonizar la economía, comunidades locales advierten sobre impactos hídricos y sociales.',
    fallbackPrompt:
      '¿Cómo debería equilibrarse la extracción de minerales necesarios para la transición energética con la protección de los ecosistemas locales? Argumenta tu punto de vista.',
  },
];

/**
 * Adaptador de Capa 1 para Comunicación Escrita (primera llamada IA: consigna detonante).
 */
@Injectable()
export class DebateTopicsSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'debate' as const;
  private readonly logger = new Logger(DebateTopicsSourceAdapter.name);

  constructor(
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(_moduleSlug: string, _count: number): Promise<GeneratedContentBatch> {
    const topic = DEBATE_TOPICS[Math.floor(Math.random() * DEBATE_TOPICS.length)]!;
    const citation = 'Banco de temas de debate Saber Pro Simulator (CC BY 4.0).';

    if (this.aiGenerator.isConfigured()) {
      try {
        const generated = await this.aiGenerator.generateEssayPrompt({
          title: topic.title,
          context: topic.context,
          sourceCitation: citation,
        });
        return {
          source: this.sourceName,
          stimuli: [generated.stimulus],
          questions: generated.questions,
          resources: [],
        };
      } catch (err) {
        this.logger.warn(
          `AI essay prompt generation failed for "${topic.title}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const stimKey = `ce-deb-${createHash('sha256').update(topic.title).digest('hex').slice(0, 10)}`;
    const fp = createHash('sha256').update(`debate|${topic.title}`).digest('hex').slice(0, 22);

    return {
      source: this.sourceName,
      stimuli: [
        {
          clientKey: stimKey,
          title: topic.title,
          contentType: 'prompt',
          bodyMarkdown: topic.context,
          sourceCitation: citation,
          license: 'CC BY 4.0',
        },
      ],
      questions: [
        {
          competencyName: 'Producción argumentativa',
          stimulusKey: stimKey,
          questionType: 'essay',
          difficulty: 'medium',
          promptMarkdown: topic.fallbackPrompt,
          generalExplanation:
            'Un ensayo sólido presenta una tesis explícita, al menos dos argumentos desarrollados con ejemplos y una conclusión coherente.',
          studyTip: 'Organiza tu texto en introducción, desarrollo con conectores lógicos y conclusión.',
          origin: 'public_api',
          fingerprint: `debate-${fp}`,
          rubricJson: {
            criteria: [
              'Forma de expresión (claridad, puntuación y precisión léxica)',
              'Planteamiento definido (tesis y desarrollo argumentativo)',
              'Organización del texto (estructura y conectores)',
            ],
          },
          options: [],
        },
      ],
      resources: [],
    };
  }
}
