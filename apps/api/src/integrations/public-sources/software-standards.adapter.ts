import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../ai-generator/ai-generator.port.js';
import type { ContentSourcePort, GeneratedContentBatch } from './public-source.port.js';

interface SoftwareStandardSpec {
  title: string;
  context: string;
  mermaid: string;
  prompt: string;
  correctOption: string;
  distractors: [string, string, string];
  explanation: string;
  competencyName: 'Especificación y requisitos' | 'Modelado y arquitectura';
}

const SOFTWARE_STANDARDS: readonly SoftwareStandardSpec[] = [
  {
    title: 'Patrón Strategy (GoF) en procesamiento de pagos',
    context:
      'Una plataforma de comercio electrónico requiere admitir nuevos medios de pago sin modificar la lógica central del carrito de compras ni acumular condicionales rígidos.',
    mermaid: [
      'classDiagram',
      '  class CheckoutService {',
      '    -strategy PaymentStrategy',
      '    +pay(amount)',
      '  }',
      '  class PaymentStrategy {',
      '    <<interface>>',
      '    +charge(amount)',
      '  }',
      '  CheckoutService --> PaymentStrategy',
      '  PaymentStrategy <|.. CardPayment',
      '  PaymentStrategy <|.. TransferPayment',
    ].join('\n'),
    prompt: 'Con base en el diagrama UML de clases, ¿qué principio de diseño se favorece principalmente al usar PaymentStrategy?',
    correctOption: 'Principio abierto/cerrado: permite agregar nuevos medios de pago sin modificar CheckoutService.',
    distractors: [
      'Acoplamiento fuerte: obliga a reescribir CheckoutService por cada proveedor.',
      'Herencia múltiple rígida entre los diferentes medios de pago.',
      'Duplicación de la lógica de negocio dentro del controlador HTTP.',
    ],
    explanation: 'Strategy encapsula algoritmos intercambiables tras una interfaz común, permitiendo extender el sistema sin alterar el contexto.',
    competencyName: 'Modelado y arquitectura',
  },
  {
    title: 'Normalización SQL (3FN) en gestión académica',
    context:
      'Un sistema universitario almacena inscripciones separando estudiantes, cursos y matrículas en entidades normalizadas para evitar anomalías de inserción, actualización y borrado.',
    mermaid: [
      'erDiagram',
      '  STUDENT ||--o{ ENROLLMENT : registers',
      '  COURSE ||--o{ ENROLLMENT : includes',
      '  STUDENT {',
      '    uuid id PK',
      '    string email UK',
      '  }',
      '  COURSE {',
      '    uuid id PK',
      '    string code UK',
      '  }',
      '  ENROLLMENT {',
      '    uuid student_id FK',
      '    uuid course_id FK',
      '    numeric grade',
      '  }',
    ].join('\n'),
    prompt: 'Según el diagrama entidad-relación, ¿por qué se incorpora la tabla intermedia ENROLLMENT entre STUDENT y COURSE?',
    correctOption: 'Para resolver una relación muchos-a-muchos y almacenar atributos propios de la inscripción como grade.',
    distractors: [
      'Para eliminar todas las claves foráneas y mejorar la redundancia controlada.',
      'Porque SQL prohíbe definir claves primarias UUID en tablas de negocio.',
      'Para restringir que cada estudiante solo pueda cursar una única asignatura.',
    ],
    explanation: 'Las relaciones N:M se implementan en modelos relacionales mediante una tabla asociativa con claves foráneas y atributos de la relación.',
    competencyName: 'Modelado y arquitectura',
  },
  {
    title: 'Flujo de autenticación y requisitos de seguridad (OAuth / JWT)',
    context:
      'Un equipo de desarrollo diseña el inicio de sesión delegando la verificación de credenciales a un proveedor externo de identidad y protegiendo la API mediante tokens Bearer.',
    mermaid: [
      'sequenceDiagram',
      '  actor User',
      '  participant Web as Angular App',
      '  participant Auth as Identity Provider',
      '  participant API as NestJS API',
      '  User->>Web: Credentials',
      '  Web->>Auth: Authenticate',
      '  Auth-->>Web: Access Token (JWT)',
      '  Web->>API: GET /resource (Bearer JWT)',
      '  API-->>Web: 200 OK',
    ].join('\n'),
    prompt: 'Al redactar la especificación de requisitos para este diagrama de secuencia, ¿cuál restricción corresponde a una dependencia externa fuera del control directo de la API?',
    correctOption: 'La disponibilidad y el formato de respuesta del proveedor externo de identidad (Identity Provider).',
    distractors: [
      'La validación del encabezado Authorization dentro del guard de NestJS.',
      'El código de estado HTTP devuelto por los controladores propios.',
      'El manejo del botón de cierre de sesión en la interfaz Angular.',
    ],
    explanation: 'Diferenciar entre decisiones internas y restricciones externas (SLA/formato de terceros) es clave en la especificación de requisitos.',
    competencyName: 'Especificación y requisitos',
  },
  {
    title: 'Patrón Observer en arquitectura orientada a eventos',
    context:
      'Un sistema de monitoreo industrial debe alertar simultáneamente por correo, panel web y webhook cada vez que un sensor supere un umbral crítico, permitiendo suscribir nuevos canales dinámicamente.',
    mermaid: [
      'classDiagram',
      '  class AlertSubject {',
      '    -observers List',
      '    +subscribe(o)',
      '    +notify(event)',
      '  }',
      '  class AlertObserver {',
      '    <<interface>>',
      '    +update(event)',
      '  }',
      '  AlertSubject o-- AlertObserver',
      '  AlertObserver <|.. EmailAlert',
      '  AlertObserver <|.. WebhookAlert',
    ].join('\n'),
    prompt: '¿Qué beneficio arquitectónico principal ofrece aplicar el patrón Observer mostrado en el diagrama?',
    correctOption: 'Desacoplar el emisor de eventos de los canales de notificación para añadir suscriptores sin modificar AlertSubject.',
    distractors: [
      'Acoplar AlertSubject a las clases concretas EmailAlert y WebhookAlert.',
      'Garantizar que solo un único canal pueda recibir notificaciones por evento.',
      'Eliminar la necesidad de interfaces o contratos entre módulos.',
    ],
    explanation: 'Observer establece una dependencia uno-a-muchos basada en una abstracción, permitiendo agregar nuevos consumidores sin tocar el productor.',
    competencyName: 'Modelado y arquitectura',
  },
  {
    title: 'Arquitectura Hexagonal (Puertos y Adaptadores)',
    context:
      'Un equipo quiere independizar la lógica de dominio del proveedor de persistencia y de la API de IA para poder intercambiar implementaciones y facilitar pruebas unitarias aisladas.',
    mermaid: [
      'classDiagram',
      '  class DomainUseCase {',
      '    -repo RepositoryPort',
      '  }',
      '  class RepositoryPort {',
      '    <<interface>>',
      '    +save(entity)',
      '  }',
      '  DomainUseCase --> RepositoryPort',
      '  RepositoryPort <|.. SupabaseAdapter',
      '  RepositoryPort <|.. InMemoryAdapter',
    ].join('\n'),
    prompt: 'Según el diagrama de puertos y adaptadores, ¿por qué resulta más sencillo probar DomainUseCase en pruebas unitarias?',
    correctOption: 'Porque puede inyectarse InMemoryAdapter cumpliendo RepositoryPort sin depender de Supabase real.',
    distractors: [
      'Porque el caso de uso instancia directamente el SDK de Supabase dentro de sus métodos.',
      'Porque la interfaz RepositoryPort obliga a usar una base de datos física en cada test.',
      'Porque la arquitectura hexagonal impide utilizar inyección de dependencias.',
    ],
    explanation: 'La inversión de dependencias permite sustituir adaptadores de infraestructura por doubles o implementaciones en memoria durante las pruebas.',
    competencyName: 'Modelado y arquitectura',
  },
  {
    title: 'Índices compuestos y transacciones ACID en SQL',
    context:
      'Un servicio de pagos registra movimientos bancarios de alto volumen donde se requiere atomicidad en débito/crédito y consultas rápidas filtrando por cuenta y rango de fechas.',
    mermaid: [
      'erDiagram',
      '  ACCOUNT ||--o{ LEDGER_ENTRY : owns',
      '  ACCOUNT {',
      '    uuid id PK',
      '    numeric balance',
      '  }',
      '  LEDGER_ENTRY {',
      '    uuid id PK',
      '    uuid account_id FK',
      '    numeric amount',
      '    timestamptz created_at',
      '  }',
    ].join('\n'),
    prompt: '¿Qué combinación de mecanismos de base de datos satisface mejor los requisitos de consistencia y rendimiento descritos?',
    correctOption: 'Transacciones ACID para actualizar saldo y asientos atómicamente, junto con un índice compuesto en (account_id, created_at).',
    distractors: [
      'Ejecutar inserciones independientes sin transacción y eliminar la clave foránea account_id.',
      'Almacenar los movimientos como texto plano separado por comas en una sola columna.',
      'Deshabilitar el control de concurrencia para permitir lecturas sucias sobre balance.',
    ],
    explanation: 'La atomicidad ACID previene saldos inconsistentes y el índice en (account_id, created_at) acelera filtros por cuenta ordenados por fecha.',
    competencyName: 'Modelado y arquitectura',
  },
  {
    title: 'API Gateway y desacoplamiento de microservicios',
    context:
      'Una aplicación web y una móvil consumen múltiples servicios internos (catálogo, pedidos, pagos). Se introduce un API Gateway para centralizar autenticación, rate limiting y enrutamiento.',
    mermaid: [
      'flowchart LR',
      '  Web[Cliente Web] --> GW[API Gateway]',
      '  Mobile[App Móvil] --> GW',
      '  GW --> Cat[Servicio Catálogo]',
      '  GW --> Ord[Servicio Pedidos]',
      '  GW --> Pay[Servicio Pagos]',
    ].join('\n'),
    prompt: '¿Cuál requisito no funcional se beneficia directamente al centralizar el acceso en el API Gateway del diagrama?',
    correctOption: 'Seguridad y observabilidad transversales (autenticación, límite de tasa y trazabilidad) en un punto único de entrada.',
    distractors: [
      'Aumentar el número de credenciales públicas que cada cliente debe conocer por servicio.',
      'Acoplar directamente la app móvil a la dirección IP privada de la base de datos.',
      'Garantizar cero latencia física de red entre microservicios.',
    ],
    explanation: 'El API Gateway evita duplicar políticas transversales (JWT, throttling, CORS) en cada servicio interno y oculta la topología interna.',
    competencyName: 'Especificación y requisitos',
  },
];

/**
 * Adaptador de Capa 1 para Diseño de Software (UML, GoF, SQL) con diagramas Mermaid.js.
 */
@Injectable()
export class SoftwareStandardsSourceAdapter implements ContentSourcePort {
  readonly sourceName = 'software_standards' as const;
  private readonly logger = new Logger(SoftwareStandardsSourceAdapter.name);

  constructor(
    @Inject(AI_QUESTION_GENERATOR_PORT)
    private readonly aiGenerator: AiQuestionGeneratorPort,
  ) {}

  async fetchBatch(_moduleSlug: string, count: number): Promise<GeneratedContentBatch> {
    const spec = SOFTWARE_STANDARDS[Math.floor(Math.random() * SOFTWARE_STANDARDS.length)]!;
    const citation = 'Estándares abiertos de ingeniería de software (UML, GoF, SQL).';

    if (this.aiGenerator.isConfigured()) {
      try {
        const generated = await this.aiGenerator.generateSoftwareDesignQuestions({
          sourceTag: 'software_standards',
          topicTitle: spec.title,
          contextText: spec.context,
          sourceCitation: citation,
          license: 'CC BY 4.0',
          questionCount: Math.min(Math.max(count, 2), 3),
        });
        return {
          source: this.sourceName,
          stimuli: [generated.stimulus],
          questions: generated.questions,
          resources: [],
        };
      } catch (err) {
        this.logger.warn(
          `AI generation failed for software standard "${spec.title}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const stimKey = `ds-std-${createHash('sha256').update(spec.title).digest('hex').slice(0, 10)}`;
    const fp = createHash('sha256').update(`software_standards|${spec.title}`).digest('hex').slice(0, 22);
    const options = [
      { contentMarkdown: spec.correctOption, isCorrect: true, explanation: spec.explanation },
      ...spec.distractors.map((d) => ({
        contentMarkdown: d,
        isCorrect: false,
        explanation: 'No se deduce del diagrama ni sigue las buenas prácticas de ingeniería de software.',
      })),
    ].sort(() => Math.random() - 0.5);

    return {
      source: this.sourceName,
      stimuli: [
        {
          clientKey: stimKey,
          title: spec.title,
          contentType: 'diagram',
          bodyMarkdown: `${spec.context}\n\n\`\`\`mermaid\n${spec.mermaid}\n\`\`\``,
          sourceCitation: citation,
          license: 'CC BY 4.0',
        },
      ],
      questions: [
        {
          competencyName: spec.competencyName,
          stimulusKey: stimKey,
          questionType: 'single_choice',
          difficulty: 'medium',
          promptMarkdown: spec.prompt,
          generalExplanation: spec.explanation,
          studyTip: 'Lee primero las relaciones y flechas del diagrama (dependencia, herencia, cardinalidad) antes de responder.',
          origin: 'public_api',
          fingerprint: `ds-std-${fp}`,
          options: options.map((opt, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx]!,
            ...opt,
          })),
        },
      ],
      resources: [],
    };
  }
}
