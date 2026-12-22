import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface ConstitutionCase {
  article: string;
  title: string;
  text: string;
  conflictQuestion: string;
  correctOption: string;
  distractors: [string, string, string];
  explanation: string;
  competencyName: 'Conocimientos constitucionales' | 'Pensamiento sistémico' | 'Multiperspectivismo y argumentación';
}

const CONSTITUTION_CASES: readonly ConstitutionCase[] = [
  {
    article: 'Artículo 86',
    title: 'Acción de tutela y protección de derechos fundamentales',
    text: 'Toda persona tendrá acción de tutela para reclamar ante los jueces la protección inmediata de sus derechos constitucionales fundamentales cuando resulten vulnerados o amenazados por la acción u omisión de cualquier autoridad pública. La protección consistirá en una orden para que aquel respecto de quien se solicita actúe o se abstenga de hacerlo.',
    conflictQuestion: 'A una ciudadana con enfermedad crónica le niegan un medicamento esencial ordenado por su médico tratante argumentando trámites administrativos internos. Según el artículo 86 de la Constitución, el mecanismo inmediato procedente es:',
    correctOption: 'Interponer una acción de tutela para exigir la protección inmediata del derecho fundamental a la salud.',
    distractors: [
      'Esperar indefinidamente a que la entidad concluya su reforma administrativa.',
      'Presentar únicamente una solicitud de revocatoria directa del contrato de la entidad.',
      'Interponer una acción de cumplimiento penal contra el médico tratante.',
    ],
    explanation: 'La acción de tutela (art. 86) es el mecanismo preferente y sumario para la protección inmediata de derechos fundamentales vulnerados o amenazados.',
    competencyName: 'Conocimientos constitucionales',
  },
  {
    article: 'Artículo 79',
    title: 'Derecho al ambiente sano y participación comunitaria',
    text: 'Todas las personas tienen derecho a gozar de un ambiente sano. La ley garantizará la participación de la comunidad en las decisiones que puedan afectarlo. Es deber del Estado proteger la diversidad e integridad del ambiente.',
    conflictQuestion: 'Una alcaldía autoriza ampliar una vía principal atravesando un humedal protegido sin consultar a las comunidades vecinas. ¿Qué tensión entre dimensiones evidencia principalmente este caso?',
    correctOption: 'Un conflicto entre desarrollo de infraestructura/movilidad y la protección ambiental junto con la participación ciudadana.',
    distractors: [
      'Un acuerdo unánime entre todos los actores sobre la eliminación de zonas verdes.',
      'Una disputa exclusivamente tributaria sin efectos sobre el entorno o la ciudadanía.',
      'La ausencia de competencias constitucionales del Estado en materia ambiental.',
    ],
    explanation: 'El pensamiento sistémico exige reconocer cómo una decisión pública impacta simultáneamente dimensiones ambientales, sociales y económicas.',
    competencyName: 'Pensamiento sistémico',
  },
  {
    article: 'Artículo 23',
    title: 'Derecho fundamental de petición',
    text: 'Toda persona tiene derecho a presentar peticiones respetuosas a las autoridades por motivos de interés general o particular y a obtener pronta resolución. El legislador podrá reglamentar su ejercicio ante organizaciones privadas para garantizar derechos fundamentales.',
    conflictQuestion: 'Un grupo de estudiantes solicita por escrito información presupuestal pública de un programa de becas y no recibe respuesta en los términos legales. ¿Qué principio constitucional se ve vulnerado?',
    correctOption: 'El derecho fundamental de petición y el acceso oportuno a información de interés general.',
    distractors: [
      'La prohibición de los estudiantes de formular solicitudes ante autoridades.',
      'El deber ciudadano de aceptar decisiones administrativas sin explicación.',
      'El carácter secreto de todo presupuesto ejecutado con recursos públicos.',
    ],
    explanation: 'El artículo 23 garantiza no solo presentar la solicitud respetuosa, sino obtener una respuesta clara, de fondo y oportuna.',
    competencyName: 'Conocimientos constitucionales',
  },
  {
    article: 'Artículo 13',
    title: 'Igualdad ante la ley y medidas afirmativas',
    text: 'Todas las personas nacen libres e iguales ante la ley y gozarán de los mismos derechos, libertades y oportunidades sin ninguna discriminación. El Estado promoverá las condiciones para que la igualdad sea real y efectiva y adoptará medidas en favor de grupos discriminados o marginados.',
    conflictQuestion: 'Una universidad pública reserva cupos especiales para aspirantes provenientes de municipios rurales con baja cobertura educativa. Quienes se oponen alegan trato desigual; quienes apoyan citan la equidad material. ¿Qué perspectiva sustenta la medida constitucionalmente?',
    correctOption: 'El Estado puede adoptar acciones afirmativas para lograr una igualdad real y efectiva frente a brechas históricas.',
    distractors: [
      'La Constitución prohíbe cualquier medida diferenciada incluso para población vulnerable.',
      'Solo las universidades privadas pueden implementar criterios de inclusión territorial.',
      'La igualdad constitucional equivale únicamente a omitir la situación socioeconómica de los aspirantes.',
    ],
    explanation: 'El artículo 13 protege tanto la igualdad formal como la igualdad material, habilitando acciones afirmativas para grupos en situación de desigualdad.',
    competencyName: 'Multiperspectivismo y argumentación',
  },
  {
    article: 'Artículo 88',
    title: 'Acciones populares y derechos colectivos',
    text: 'La ley regulará las acciones populares para la protección de los derechos e intereses colectivos, relacionados con el patrimonio, el espacio, la seguridad y la salubridad públicos, la moral administrativa, el ambiente y la libre competencia económica.',
    conflictQuestion: 'Los habitantes de un barrio denuncian el vertimiento recurrente de residuos industriales en un río que abastece a varias veredas. ¿Qué instrumento constitucional está diseñado específicamente para proteger este interés colectivo?',
    correctOption: 'La acción popular, orientada a prevenir y cesar la vulneración de derechos e intereses colectivos.',
    distractors: [
      'El hábeas corpus, porque se refiere exclusivamente a la libertad personal.',
      'Una petición de pérdida de nacionalidad contra los administradores de la fábrica.',
      'El voto en blanco como mecanismo judicial sancionatorio directo.',
    ],
    explanation: 'Las acciones populares (art. 88) protegen derechos colectivos como el ambiente sano, la salubridad pública y el espacio público.',
    competencyName: 'Conocimientos constitucionales',
  },
  {
    article: 'Artículo 330',
    title: 'Consulta previa y explotación de recursos en territorios indígenas',
    text: 'La explotación de los recursos naturales en los territorios indígenas se hará sin desmedro de la integridad cultural, social y económica de las comunidades indígenas. En las decisiones que se adopten respecto de dicha explotación, el Gobierno propiciará la participación de los representantes de las respectivas comunidades.',
    conflictQuestion: 'Una empresa minera busca iniciar exploración en un resguardo indígena para generar regalías municipales, mientras la comunidad exige salvaguardar sus fuentes de agua y territorio ancestral. ¿Cuál análisis refleja mejor el multiperspectivismo?',
    correctOption: 'Reconocer los intereses económicos del municipio y el Estado, al tiempo que se garantiza la consulta previa y la integridad cultural de la comunidad.',
    distractors: [
      'Asumir que las regalías económicas anulan automáticamente cualquier derecho territorial.',
      'Calificar la postura empresarial como ilícita sin evaluar la normativa aplicable.',
      'Ignorar el papel mediador del Estado frente al conflicto de intereses.',
    ],
    explanation: 'El análisis multiperspectivista exige identificar los intereses legítimos y tensiones entre actores sin reducir el problema a una única postura.',
    competencyName: 'Multiperspectivismo y argumentación',
  },
];

/**
 * Adaptador de Capa 1 para Competencias Ciudadanas basado en artículos de la
 * Constitución Política de Colombia (1991) y conflictos entre actores.
 */
@Injectable()
export class ConstitutionSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'constitution' as const;
  private readonly logger = new Logger(ConstitutionSourceAdapter.name);

  constructor(
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(_moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const safeCount = Math.min(Math.max(count, 1), 2);
    const shuffled = [...CONSTITUTION_CASES].sort(() => Math.random() - 0.5).slice(0, safeCount);

    const stimuli: GeneratedContentBatch['stimuli'] = [];
    const questions: GeneratedContentBatch['questions'] = [];
    const resources: GeneratedContentBatch['resources'] = [
      {
        title: 'Constitución Política de Colombia (1991) — Texto completo',
        resourceType: 'reading',
        url: 'https://www.corteconstitucional.gov.co/inicio/Constitucion%20politica%20de%20Colombia.pdf',
        authorOrSource: 'Corte Constitucional de Colombia',
        license: 'Dominio público / Oficial',
        summary: 'Referente oficial de derechos fundamentales, mecanismos de participación y acciones constitucionales.',
        isOfficial: true,
      },
    ];

    for (const item of shuffled) {
      const citation = `Constitución Política de Colombia (1991), ${item.article}.`;
      const sourceUrl =
        'https://www.corteconstitucional.gov.co/inicio/Constitucion%20politica%20de%20Colombia.pdf';

      if (this.aiGenerator.isConfigured()) {
        try {
          const generated = await this.aiGenerator.generateDomainQuestions({
            moduleSlug: 'competencias-ciudadanas',
            sourceTag: 'constitution',
            title: `${item.article}: ${item.title}`,
            bodyMarkdown: item.text,
            sourceCitation: citation,
            sourceUrl,
            license: 'Dominio público (Constitución 1991)',
            questionCount: 3,
          });
          stimuli.push(generated.stimulus);
          questions.push(...generated.questions);
          continue;
        } catch (err) {
          this.logger.warn(
            `AI generation failed for ${item.article}, using deterministic fallback: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const stimKey = `const-${createHash('sha256').update(item.article).digest('hex').slice(0, 10)}`;
      stimuli.push({
        clientKey: stimKey,
        title: `${item.article}: ${item.title}`,
        contentType: 'text',
        bodyMarkdown: item.text,
        sourceCitation: citation,
        sourceUrl,
        license: 'Dominio público',
      });

      const options = [
        { contentMarkdown: item.correctOption, isCorrect: true, explanation: item.explanation },
        ...item.distractors.map((d) => ({
          contentMarkdown: d,
          isCorrect: false,
          explanation: 'No responde adecuadamente al principio constitucional ni al equilibrio entre actores del caso.',
        })),
      ].sort(() => Math.random() - 0.5);

      const fp = createHash('sha256')
        .update(`constitution|${item.article}|${item.conflictQuestion}`)
        .digest('hex')
        .slice(0, 22);

      questions.push({
        competencyName: item.competencyName,
        stimulusKey: stimKey,
        questionType: 'single_choice',
        difficulty: 'medium',
        promptMarkdown: item.conflictQuestion,
        generalExplanation: item.explanation,
        studyTip: 'Identifica primero el derecho en tensión y los actores involucrados antes de elegir la opción.',
        origin: 'public_api',
        fingerprint: `const-${fp}`,
        options: options.map((opt, idx) => ({
          label: ['A', 'B', 'C', 'D'][idx]!,
          ...opt,
        })),
      });
    }

    return { source: this.sourceName, stimuli, questions, resources };
  }
}
