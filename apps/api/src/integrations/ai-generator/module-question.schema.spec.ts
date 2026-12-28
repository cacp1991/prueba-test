import { describe, expect, it } from 'vitest';
import { getModuleExpertProfile } from './module-expert-profiles.js';
import {
  generatedExpertModuleBatchSchema,
  validateAndMapExpertModuleBatch,
} from './module-question.schema.js';

describe('validateAndMapExpertModuleBatch', () => {
  it('maps valid Spanish single-choice questions for diseno-de-software without markdown asterisks', () => {
    const profile = getModuleExpertProfile('diseno-de-software')!;
    const result = validateAndMapExpertModuleBatch(profile, {
      stimulus: {
        title: '**Plataforma de inscripciones en un instituto tecnológico**',
        contentType: 'text',
        bodyMarkdown:
          'Un instituto tecnológico desarrolla una API REST para gestionar matrículas en línea con alta concurrencia y requiere aislar la lógica de negocio del motor PostgreSQL.',
      },
      questions: [
        {
          competencyName: 'Modelado y arquitectura',
          difficulty: 'medium',
          promptMarkdown: '¿Qué principio arquitectónico permite **sustituir la base de datos** sin reescribir los casos de uso?',
          options: [
            { label: 'A', contentMarkdown: 'Inversión de dependencias mediante puertos e interfaces.', isCorrect: true, explanation: 'Correcta: desacopla dominio e infraestructura.' },
            { label: 'B', contentMarkdown: 'Consultas SQL directas dentro de los controladores HTTP.', isCorrect: false, explanation: 'Acopla la presentación al motor SQL.' },
            { label: 'C', contentMarkdown: 'Variables globales compartidas entre módulos.', isCorrect: false, explanation: 'Dificulta el mantenimiento y las pruebas.' },
            { label: 'D', contentMarkdown: 'Duplicar toda la lógica en disparadores de base de datos.', isCorrect: false, explanation: 'Genera fuerte acoplamiento al proveedor.' },
          ],
          generalExplanation: 'La inversión de dependencias garantiza que el dominio dependa de contratos y no de detalles técnicos.',
          studyTip: 'Aplica puertos y adaptadores cuando necesites independencia tecnológica.',
        },
      ],
    });

    expect(result.stimuli).toHaveLength(1);
    expect(result.stimuli[0]?.title).not.toContain('**');
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.promptMarkdown).not.toContain('**');
    expect(result.questions[0]?.stimulusKey).toBe(result.stimuli[0]?.clientKey);
  });

  it('rejects English content generated for Spanish modules while accepting English for ingles', () => {
    const lcProfile = getModuleExpertProfile('lectura-critica')!;
    const englishBatch = {
      stimulus: {
        title: 'Artificial intelligence in modern universities',
        contentType: 'text' as const,
        bodyMarkdown:
          'This study examines how students in technology bootcamps use artificial intelligence tools to accelerate their learning process and solve engineering problems.',
      },
      questions: [
        {
          competencyName: 'Articulación global',
          difficulty: 'medium' as const,
          promptMarkdown: 'What is the main thesis of the text regarding bootcamp students?',
          options: [
            { label: 'A' as const, contentMarkdown: 'AI tools accelerate learning.', isCorrect: true, explanation: 'Matches the passage directly.' },
            { label: 'B' as const, contentMarkdown: 'Students avoid computers.', isCorrect: false, explanation: 'Contradicts the passage.' },
            { label: 'C' as const, contentMarkdown: 'Bootcamps banned software.', isCorrect: false, explanation: 'Not supported by the text.' },
            { label: 'D' as const, contentMarkdown: 'Learning takes decades.', isCorrect: false, explanation: 'Incorrect inference.' },
          ],
          generalExplanation: 'The text highlights how modern students apply AI in their learning workflows.',
        },
      ],
    };

    expect(validateAndMapExpertModuleBatch(lcProfile, englishBatch).questions).toHaveLength(0);

    const enProfile = getModuleExpertProfile('ingles')!;
    expect(validateAndMapExpertModuleBatch(enProfile, englishBatch).questions).toHaveLength(1);
  });

  it('supports essay questions for comunicacion-escrita and filters history overlap', () => {
    const ceProfile = getModuleExpertProfile('comunicacion-escrita')!;
    const batch = {
      stimulus: {
        title: 'Uso de inteligencia artificial en evaluaciones universitarias',
        contentType: 'prompt' as const,
        bodyMarkdown:
          'En varias universidades y bootcamps se debate si las evaluaciones deben prohibir o integrar asistentes de inteligencia artificial durante el desarrollo de proyectos reales.',
      },
      questions: [
        {
          competencyName: 'Producción argumentativa',
          difficulty: 'medium' as const,
          promptMarkdown:
            '¿Considera que las universidades deben integrar la inteligencia artificial en sus evaluaciones prácticas? Argumente su postura.',
          options: [],
          generalExplanation: 'Se evalúa tesis clara, argumentos sólidos, organización y redacción.',
        },
      ],
    };

    const fresh = validateAndMapExpertModuleBatch(ceProfile, batch);
    expect(fresh.questions).toHaveLength(1);
    expect(fresh.questions[0]?.questionType).toBe('essay');

    const repeated = validateAndMapExpertModuleBatch(ceProfile, batch, {
      previousPrompts: [],
      previousStimulusTitles: ['Uso de inteligencia artificial en evaluaciones universitarias'],
    });
    expect(repeated.questions).toHaveLength(0);
    expect(repeated.stimuli).toHaveLength(0);
  });

  it('accepts null values in optional schema fields returned by reasoning models', () => {
    const profile = getModuleExpertProfile('diseno-de-software')!;
    const parsedWithNulls = generatedExpertModuleBatchSchema.parse({
      stimulus: {
        title: 'API de inventario para laboratorio universitario',
        contentType: 'text',
        bodyMarkdown:
          'Un laboratorio universitario mantiene un servicio REST de préstamo de equipos y requiere validar contratos sin acoplarse al proveedor de base de datos.',
        sourceCitation: null,
      },
      questions: [
        {
          competencyName: 'Modelado y arquitectura',
          difficulty: 'medium',
          promptMarkdown: '¿Qué patrón permite desacoplar la lógica de préstamo del motor relacional?',
          options: [
            { label: 'A', contentMarkdown: 'Repositorio detrás de una interfaz.', isCorrect: true, explanation: 'Correcta: separa dominio de infraestructura.' },
            { label: 'B', contentMarkdown: 'SQL embebido en cada vista.', isCorrect: false, explanation: 'Acopla presentación y almacenamiento.' },
            { label: 'C', contentMarkdown: 'Singleton mutable global.', isCorrect: false, explanation: 'Dificulta pruebas aisladas.' },
            { label: 'D', contentMarkdown: 'Copiar lógica en cada endpoint.', isCorrect: false, explanation: 'Duplica reglas de negocio.' },
          ],
          generalExplanation: 'El patrón Repositorio invierte la dependencia entre negocio y persistencia.',
          studyTip: null,
        },
      ],
    });

    const mapped = validateAndMapExpertModuleBatch(profile, parsedWithNulls);
    expect(mapped.questions).toHaveLength(1);
    expect(mapped.questions[0]?.studyTip).toBeUndefined();

    const parsedWithoutStimulus = generatedExpertModuleBatchSchema.parse({
      stimulus: null,
      questions: parsedWithNulls.questions,
    });
    expect(parsedWithoutStimulus.stimulus).toBeUndefined();
  });
});
