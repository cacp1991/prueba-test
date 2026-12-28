import type { QuestionType } from '@app/shared';

/**
 * Perfil experto para cada uno de los 9 módulos activos de Saber Pro.
 * Define el idioma obligatorio, las competencias EXACTAS registradas en `public.competencies`
 * y los contextos académicos actuales (universidades, tecnológicos y bootcamps) de los últimos 2 años.
 */
export interface ModuleExpertProfile {
  slug: string;
  name: string;
  language: 'es' | 'en';
  questionType: QuestionType;
  expertRole: string;
  competencies: readonly string[];
  academicContexts: string;
  stimulusHint: string;
  recentYearRange: string;
}

function getRecentYearRange(): string {
  const currentYear = new Date().getFullYear();
  return `${currentYear - 2}–${currentYear}`;
}

export function buildModuleExpertProfiles(): Record<string, ModuleExpertProfile> {
  const recentYearRange = getRecentYearRange();

  return {
    'lectura-critica': {
      slug: 'lectura-critica',
      name: 'Lectura Crítica',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Experto en evaluación de Lectura Crítica Saber Pro (ICFES Colombia) y lingüística textual universitaria.',
      competencies: ['Comprensión local', 'Articulación global', 'Reflexión y evaluación'],
      academicContexts:
        'Ensayos universitarios recientes, divulgación científica en español, ética de la IA generativa, educación superior, sostenibilidad urbana y cultura digital en bootcamps e institutos tecnológicos.',
      stimulusHint: 'Incluye un fragmento continuo original de 170 a 260 palabras en español.',
      recentYearRange,
    },
    'razonamiento-cuantitativo': {
      slug: 'razonamiento-cuantitativo',
      name: 'Razonamiento Cuantitativo',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Experto en psicometría de Razonamiento Cuantitativo Saber Pro para pregrado de ingeniería.',
      competencies: [
        'Interpretación y representación',
        'Formulación y ejecución',
        'Argumentación cuantitativa',
      ],
      academicContexts:
        'Laboratorios de ingeniería, métricas de nube y microservicios, eficiencia energética, control de calidad industrial, proyectos de grado universitarios y bootcamps de analítica de datos.',
      stimulusHint: 'Incluye una tabla Markdown compacta con cifras realistas y coherentes.',
      recentYearRange,
    },
    'competencias-ciudadanas': {
      slug: 'competencias-ciudadanas',
      name: 'Competencias Ciudadanas',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Experto en Constitución Política de Colombia, convivencia democrática y evaluación Saber Pro de Competencias Ciudadanas.',
      competencies: [
        'Conocimientos constitucionales',
        'Pensamiento sistémico',
        'Multiperspectivismo y argumentación',
      ],
      academicContexts:
        'Dilemas contemporáneos de derechos digitales y privacidad de datos, regulación de IA en universidades, presupuestos participativos, conflictos socioambientales locales y gobierno escolar/universitario.',
      stimulusHint:
        'Incluye un caso breve y realista (110 a 180 palabras) donde interactúen dos o más actores con intereses contrapuestos.',
      recentYearRange,
    },
    'comunicacion-escrita': {
      slug: 'comunicacion-escrita',
      name: 'Comunicación escrita',
      language: 'es',
      questionType: 'essay',
      expertRole:
        'Experto evaluador de ensayos argumentativos Saber Pro (ICFES Colombia) en educación superior.',
      competencies: ['Producción argumentativa'],
      academicContexts:
        'Debates actuales de universidades, institutos tecnológicos y bootcamps sobre IA en evaluación académica, modalidad híbrida, ética profesional digital, transición energética y mercado laboral joven.',
      stimulusHint:
        'Incluye un estímulo tipo prompt (80 a 140 palabras) con dos posturas enfrentadas y una pregunta detonante abierta.',
      recentYearRange,
    },
    ingles: {
      slug: 'ingles',
      name: 'Inglés',
      language: 'en',
      questionType: 'single_choice',
      expertRole:
        'Expert CEFR A1–B2 English assessment designer for Colombian undergraduate students (Saber Pro).',
      competencies: [
        'Vocabulario y definiciones',
        'Interacción comunicativa',
        'Gramática y lectura en contexto',
      ],
      academicContexts:
        'Modern university campus life, international tech internships, coding bootcamps, remote teamwork, cloud/engineering labs, and sustainable campus initiatives.',
      stimulusHint:
        'Include a short, natural English text or workplace/campus dialogue (90 to 160 words) aligned with CEFR B1–B2.',
      recentYearRange,
    },
    'diseno-de-software': {
      slug: 'diseno-de-software',
      name: 'Diseño de Software',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Arquitecto de software sénior y evaluador Saber Pro del módulo específico de Diseño de Software.',
      competencies: ['Especificación y requisitos', 'Modelado y arquitectura'],
      academicContexts:
        'Proyectos capstone de ingeniería de sistemas, bootcamps full-stack/backend, APIs REST y mensajería asíncrona, Arquitectura Limpia, patrones GoF, UML, modelado SQL/NoSQL, observabilidad y pruebas automatizadas.',
      stimulusHint:
        'Incluye un caso técnico empresarial o de proyecto universitario (110 a 190 palabras) con requisitos funcionales, no funcionales y restricciones.',
      recentYearRange,
    },
    'estudio-proyectual': {
      slug: 'estudio-proyectual',
      name: 'Estudio Proyectual',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Arquitecto docente y evaluador Saber Pro del módulo específico de Estudio Proyectual.',
      competencies: ['Comprensión proyectual y urbana', 'Argumentación espacial y normativa'],
      academicContexts:
        'Talleres de arquitectura y urbanismo universitario, diseño bioclimático y sostenible, reutilización adaptativa de campus, espacio público inclusivo y normativa colombiana (NSR-10, Ley 388 de 1997, POT/PBOT/EOT).',
      stimulusHint:
        'Incluye una descripción proyectual o fragmento normativo/urbano (110 a 190 palabras) con variables climáticas, espaciales o de norma.',
      recentYearRange,
    },
    'formulacion-proyectos-ingenieria': {
      slug: 'formulacion-proyectos-ingenieria',
      name: 'Formulación de Proyectos de Ingeniería',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Ingeniero sénior y evaluador Saber Pro de Formulación de Proyectos de Ingeniería.',
      competencies: [
        'Responsabilidad disciplinar y ética',
        'Entorno y caracterización del proyecto',
        'Formulación y evaluación metodológica',
      ],
      academicContexts:
        'Proyectos integradores de ingeniería universitaria, SENA/institutos tecnológicos, energías limpias, IoT industrial, gestión de redes AON/CPM, ética en datos/seguridad y cumplimiento ambiental/regulatorio en Colombia.',
      stimulusHint:
        'Incluye un escenario técnico de ingeniería (110 a 190 palabras) con restricciones normativas, éticas, ambientales o de cronograma.',
      recentYearRange,
    },
    'formulacion-proyectos': {
      slug: 'formulacion-proyectos',
      name: 'Formulación, Evaluación y Gestión de Proyectos',
      language: 'es',
      questionType: 'single_choice',
      expertRole:
        'Especialista PMI/PMBOK y evaluador Saber Pro de Formulación, Evaluación y Gestión de Proyectos.',
      competencies: ['Formulación de proyectos', 'Evaluación financiera', 'Gestión y proyección'],
      academicContexts:
        'Emprendimientos tecnológicos universitarios, proyectos SaaS de bootcamps, estudios de mercado/técnico/legal, matriz DOFA, presupuestos, indicadores VPN/TIR, punto de equilibrio y seguimiento EVM.',
      stimulusHint:
        'Incluye un caso o tabla breve de flujo de caja/presupuesto/indicadores EVM (110 a 180 palabras).',
      recentYearRange,
    },
  };
}

export function getModuleExpertProfile(moduleSlug: string): ModuleExpertProfile | undefined {
  return buildModuleExpertProfiles()[moduleSlug];
}
