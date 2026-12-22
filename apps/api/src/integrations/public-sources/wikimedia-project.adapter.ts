import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { StimulusMediaMetadataDto } from '@app/shared';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface NormativeCase {
  title: string;
  query: string;
  normativeTable: string;
  contextNote: string;
  sourceCitation: string;
  fallbackPrompt: string;
  correctOption: string;
  distractors: [string, string, string];
  explanation: string;
}

interface WikimediaQueryResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          descriptionurl?: string;
        }>;
      }
    >;
  };
}

const NORMATIVE_CASES: readonly NormativeCase[] = [
  {
    title: 'Ordenamiento territorial (Ley 388 de 1997) e índices urbanísticos',
    query: 'urban planning bioclimatic architecture',
    normativeTable: [
      '| Parámetro urbanístico | Norma POT (Sector Mixto) | Propuesta preliminar |',
      '| --- | --- | --- |',
      '| Índice de ocupación máximo | 0,60 | 0,65 |',
      '| Índice de construcción máximo | 3,5 | 3,2 |',
      '| Cesión obligatoria espacio público | ≥ 20 % área neta | 15 % área neta |',
      '| Altura máxima permitida | 6 pisos | 5 pisos |',
    ].join('\n'),
    contextNote:
      'La Ley 388 de 1997 establece que los Planes de Ordenamiento Territorial (POT/PBOT/EOT) regulan el uso del suelo, los índices de ocupación y construcción y las cesiones urbanísticas obligatorias para garantizar espacio público efectivo.',
    sourceCitation: 'Ley 388 de 1997 (Colombia) y referencias visuales abiertas de Wikimedia Commons.',
    fallbackPrompt:
      'De acuerdo con la tabla de norma POT y la propuesta preliminar presentada, ¿qué ajustes resultan indispensables para cumplir la normativa urbanística antes de licenciar el proyecto?',
    correctOption: 'Reducir el índice de ocupación al 0,60 o menos y aumentar la cesión de espacio público al menos al 20 %.',
    distractors: [
      'Aumentar el índice de construcción a 4,0 para compensar la falta de espacio público.',
      'Eliminar un piso adicional aunque la altura actual ya cumpla el límite normativo.',
      'Aprobar el proyecto tal como está porque el índice de construcción no supera 3,5.',
    ],
    explanation:
      'El proyecto incumple dos parámetros obligatorios: ocupación (0,65 > 0,60) y cesión de espacio público (15 % < 20 %).',
  },
  {
    title: 'Seguridad humana y evacuación (NSR-10 Títulos J y K)',
    query: 'modern architecture facade daylight',
    normativeTable: [
      '| Criterio NSR-10 (Títulos J y K) | Requisito mínimo | Diseño actual |',
      '| --- | --- | --- |',
      '| Grupo de uso | I (Institucional / Educativo) | I (Educativo) |',
      '| Distancia máxima de recorrido a salida (sin rociadores) | 45 m | 58 m |',
      '| Ancho libre mínimo de escaleras de evacuación | 1,20 m | 1,10 m |',
      '| Ventilación cruzada / iluminación natural | Recomendada bioclimática | Fachada oeste sin protección solar |',
    ].join('\n'),
    contextNote:
      'El Reglamento Colombiano de Construcción Sismo Resistente (NSR-10), en sus Títulos J y K, establece requisitos de protección contra incendios, distancias máximas de recorrido y medios de evacuación seguros.',
    sourceCitation: 'NSR-10 Títulos J y K (Colombia) y archivo abierto Wikimedia Commons.',
    fallbackPrompt:
      'Al evaluar el diseño educativo frente a los Títulos J y K de la NSR-10, ¿cuál intervención técnica prioriza la seguridad humana y la habitabilidad bioclimática?',
    correctOption: 'Reubicar/añadir una salida de evacuación (≤ 45 m), ampliar la escalera a 1,20 m e incorporar protección solar en fachada oeste.',
    distractors: [
      'Mantener el recorrido de 58 m e instalar únicamente acabados decorativos de madera.',
      'Reducir el ancho de la escalera a 0,90 m para ganar superficie útil de aulas.',
      'Cerrar completamente los vanos de fachada para evitar la incidencia solar sin ventilación mecánica.',
    ],
    explanation:
      'Cumplir NSR-10 implica acortar recorridos de evacuación, garantizar anchos mínimos y resolver el confort térmico en fachada oeste con protección solar.',
  },
  {
    title: 'Sostenibilidad bioclimática y sistema estructural (NSR-10 Título A)',
    query: 'sustainable building courtyard colombia',
    normativeTable: [
      '| Variable de análisis | Alternativa A | Alternativa B |',
      '| --- | --- | --- |',
      '| Orientación de fachadas principales | Este–Oeste sin aleros | Norte–Sur con patio central ventilado |',
      '| Relación ventana–pared (WWR) | 85 % vidrio simple | 45 % con control solar pasivo |',
      '| Sistema estructural (NSR-10 A.3) | Pórticos sin continuidad vertical | Pórticos regulares con diafragma rígido |',
    ].join('\n'),
    contextNote:
      'Un proyecto arquitectónico integral articula regularidad estructural (NSR-10 Título A) con estrategias pasivas de confort térmico, iluminación natural y relación coherente con el entorno urbano.',
    sourceCitation: 'NSR-10 Título A y criterios de diseño bioclimático (Wikimedia Commons).',
    fallbackPrompt:
      'Comparando ambas alternativas bajo criterios sismorresistentes y bioclimáticos, ¿por qué resulta técnicamente superior la Alternativa B?',
    correctOption: 'Porque asegura continuidad y regularidad estructural frente a sismos y reduce la ganancia térmica con estrategias pasivas.',
    distractors: [
      'Porque el 85 % de vidrio simple maximiza el aislamiento térmico en climas cálidos.',
      'Porque la discontinuidad vertical de los pórticos disipa mejor las fuerzas sísmicas.',
      'Porque el patio central impide la ventilación cruzada y la iluminación difusa.',
    ],
    explanation:
      'La regularidad estructural mejora el desempeño sísmico (NSR-10 Título A) y la orientación Norte–Sur con control solar disminuye la carga térmica.',
  },
  {
    title: 'Espacio público efectivo y accesibilidad universal (NTC 6047)',
    query: 'urban plaza pedestrian accessibility',
    normativeTable: [
      '| Criterio de espacio público | Referente técnico | Diseño actual |',
      '| --- | --- | --- |',
      '| Ancho libre de andén accesible | ≥ 2,00 m | 1,40 m |',
      '| Pendiente longitudinal máxima en rampa | 8 % | 12 % |',
      '| Superficie permeable / arborización | ≥ 30 % | 12 % |',
    ].join('\n'),
    contextNote:
      'El diseño urbano inclusivo en Colombia articula el Decreto 1504/1998 (espacio público efectivo) con los criterios de accesibilidad física de la norma NTC 6047 para garantizar movilidad autónoma y segura.',
    sourceCitation: 'Decreto 1504 de 1998, NTC 6047 y referencias de Wikimedia Commons.',
    fallbackPrompt:
      'Frente a las metas de accesibilidad universal y calidad ambiental urbana, ¿qué intervención resulta prioritaria en el diseño actual?',
    correctOption: 'Ampliar el andén a ≥ 2,00 m, suavizar la rampa al ≤ 8 % e incrementar zonas permeables y arborización al ≥ 30 %.',
    distractors: [
      'Mantener la pendiente del 12 % porque acorta la longitud horizontal de la rampa.',
      'Reemplazar la vegetación restante por losa continua impermeable para facilitar el barrido.',
      'Reducir el ancho del andén a 1,10 m para ampliar un carril adicional de estacionamiento.',
    ],
    explanation:
      'Todos los criterios de la tabla evidencian incumplimientos críticos: ancho de andén (1,40 < 2,00 m), pendiente (12 % > 8 %) y permeabilidad (12 % < 30 %).',
  },
  {
    title: 'Amenaza sísmica y cimentaciones (NSR-10 Títulos A y H)',
    query: 'reinforced concrete foundation construction',
    normativeTable: [
      '| Variable geotécnica / estructural | Estudio de suelos | Propuesta preliminar |',
      '| --- | --- | --- |',
      '| Zona de amenaza sísmica | Alta (Aa = 0,25) | Diseño con capacidad especial (DES) |',
      '| Tipo de perfil de suelo | E (suelo blando) | Zapatas aisladas superficiales |',
      '| Nivel freático | −1,8 m | Sótano propuesto a −3,5 m sin drenaje |',
    ].join('\n'),
    contextNote:
      'La NSR-10 exige coherencia entre la amenaza sísmica (Título A) y las recomendaciones geotécnicas de cimentación (Título H), especialmente en suelos blandos con nivel freático superficial.',
    sourceCitation: 'NSR-10 Títulos A y H (Colombia) y referencias abiertas Wikimedia Commons.',
    fallbackPrompt:
      '¿Cuál inconsistencia técnica de la propuesta preliminar representa el mayor riesgo estructural y constructivo según la tabla?',
    correctOption: 'Proponer zapatas aisladas superficiales y un sótano bajo el nivel freático sin sistema de drenaje en suelo blando tipo E.',
    distractors: [
      'Exigir capacidad de disipación de energía especial (DES) en zona de amenaza sísmica alta.',
      'Considerar el perfil de suelo E como dato relevante dentro del estudio geotécnico.',
      'Establecer el nivel freático en −1,8 m como restricción de excavación.',
    ],
    explanation:
      'Los suelos tipo E y niveles freáticos altos exigen cimentaciones profundas o compensadas y control de subpresión/drenaje, no zapatas aisladas sin mitigación.',
  },
  {
    title: 'Confort térmico, isla de calor urbano y envolvente arquitectónica',
    query: 'green roof sustainable architecture',
    normativeTable: [
      '| Estrategia de envolvente | Albedo / Reflectancia | Área sombreada | Consumo HVAC estimado |',
      '| --- | --- | --- | --- |',
      '| Cubierta oscura convencional | 0,15 | 10 % | 145 kWh/m²·año |',
      '| Cubierta reflectiva con patio arbolado | 0,68 | 55 % | 96 kWh/m²·año |',
      '| Cubierta ajardinada extensiva | 0,42 | 70 % | 88 kWh/m²·año |',
    ].join('\n'),
    contextNote:
      'El aumento de temperatura superficial en centros urbanos densos (efecto isla de calor) puede mitigarse mediante materiales de alto albedo, arborización estratégica y cubiertas vegetales.',
    sourceCitation: 'Criterios bioclimáticos de arquitectura sostenible y Wikimedia Commons.',
    fallbackPrompt:
      'Al comparar las tres estrategias de envolvente presentadas, ¿cuál conclusión se sustenta directamente en los datos?',
    correctOption: 'Las cubiertas ajardinada y reflectiva reducen sustancialmente el consumo energético de climatización frente a la cubierta oscura.',
    distractors: [
      'La cubierta oscura de bajo albedo ofrece el mejor desempeño térmico y energético.',
      'Aumentar el área sombreada del 10 % al 70 % incrementa el consumo de HVAC.',
      'El albedo más bajo (0,15) evita completamente el fenómeno de isla de calor urbano.',
    ],
    explanation:
      'Pasar de 145 a 88–96 kWh/m²·año representa una reducción energética entre 34 % y 39 % gracias al mayor sombreado y reflectancia.',
  },
];

/**
 * Adaptador de Capa 1 para Estudio Proyectual: combina imágenes libres de Wikimedia Commons
 * con tablas normativas de NSR-10 y Ley 388 de 1997.
 */
@Injectable()
export class WikimediaProjectSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'wikimedia' as const;
  private readonly logger = new Logger(WikimediaProjectSourceAdapter.name);

  constructor(
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(_moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const selected = NORMATIVE_CASES[Math.floor(Math.random() * NORMATIVE_CASES.length)]!;
    const mediaMetadata = await this.fetchWikimediaImage(selected.query, selected.title);
    const bodyMarkdown = `${selected.contextNote}\n\n${selected.normativeTable}`;

    const resources: GeneratedContentBatch['resources'] = [
      {
        title: 'Ley 388 de 1997 — Ordenamiento Territorial (Colombia)',
        resourceType: 'reading',
        url: 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=339',
        authorOrSource: 'Función Pública Colombia',
        license: 'Oficial / Acceso abierto',
        summary: 'Marco legal del POT/PBOT/EOT, espacio público y licenciamiento urbanístico.',
        isOfficial: true,
      },
    ];

    if (this.aiGenerator.isConfigured()) {
      try {
        const generated = await this.aiGenerator.generateDomainQuestions({
          moduleSlug: 'estudio-proyectual',
          sourceTag: 'wikimedia',
          title: selected.title,
          bodyMarkdown,
          contentType: 'table',
          mediaMetadata,
          sourceCitation: selected.sourceCitation,
          sourceUrl: mediaMetadata?.imageUrl,
          license: 'CC BY-SA / Dominio público',
          questionCount: Math.min(Math.max(count, 2), 3),
        });
        return {
          source: this.sourceName,
          stimuli: [generated.stimulus],
          questions: generated.questions,
          resources,
        };
      } catch (err) {
        this.logger.warn(
          `AI generation failed for Estudio Proyectual (${selected.title}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const stimKey = `ep-wiki-${createHash('sha256').update(selected.title).digest('hex').slice(0, 10)}`;
    const options = [
      { contentMarkdown: selected.correctOption, isCorrect: true, explanation: selected.explanation },
      ...selected.distractors.map((d) => ({
        contentMarkdown: d,
        isCorrect: false,
        explanation: 'Contradice los parámetros técnicos o normativos expuestos en la tabla.',
      })),
    ].sort(() => Math.random() - 0.5);

    const fp = createHash('sha256')
      .update(`wikimedia|${selected.title}|${selected.fallbackPrompt}`)
      .digest('hex')
      .slice(0, 22);

    return {
      source: this.sourceName,
      stimuli: [
        {
          clientKey: stimKey,
          title: selected.title,
          contentType: 'table',
          bodyMarkdown,
          mediaMetadata,
          sourceCitation: selected.sourceCitation,
          sourceUrl: mediaMetadata?.imageUrl,
          license: 'CC BY-SA / Oficial',
        },
      ],
      questions: [
        {
          competencyName: 'Argumentación espacial y normativa',
          stimulusKey: stimKey,
          questionType: 'single_choice',
          difficulty: 'medium',
          promptMarkdown: selected.fallbackPrompt,
          generalExplanation: selected.explanation,
          studyTip: 'Contrasta cada valor propuesto con el límite normativo antes de descartar opciones.',
          origin: 'public_api',
          fingerprint: `ep-wiki-${fp}`,
          options: options.map((opt, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx]!,
            ...opt,
          })),
        },
      ],
      resources,
    };
  }

  private async fetchWikimediaImage(
    query: string,
    fallbackAlt: string,
  ): Promise<StimulusMediaMetadataDto | undefined> {
    try {
      const params = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: `${query} filetype:bitmap`,
        gsrnamespace: '6',
        gsrlimit: '5',
        prop: 'imageinfo',
        iiprop: 'url',
        iiurlwidth: '900',
        format: 'json',
      });
      const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
        headers: { 'User-Agent': 'SaberProSimulator/1.0 (educational project)' },
        signal: AbortSignal.timeout(7_000),
      });
      if (!response.ok) return undefined;

      const data = (await response.json()) as WikimediaQueryResponse;
      const pages = Object.values(data.query?.pages ?? {});
      const chosen = pages.find((p) => {
        const url = p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url ?? '';
        return url.startsWith('https://') && /\.(jpe?g|png|webp)(\?|$)/i.test(url);
      });
      if (!chosen?.imageinfo?.[0]) return undefined;

      const imageUrl = chosen.imageinfo[0].thumburl ?? chosen.imageinfo[0].url;
      if (!imageUrl) return undefined;

      return {
        imageUrl,
        imageAlt: chosen.title?.replace(/^File:/i, '') ?? fallbackAlt,
        imageCaption: `Referencia visual (Wikimedia Commons): ${(chosen.title ?? fallbackAlt).replace(/^File:/i, '')}`,
      };
    } catch {
      return undefined;
    }
  }
}
