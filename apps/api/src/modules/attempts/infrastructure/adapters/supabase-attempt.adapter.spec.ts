import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type {
  AiQuestionGeneratorPort,
  GenerationContext,
} from '../../../../integrations/ai-generator/ai-generator.port.js';
import type { EssayEvaluatorPort } from '../../../../integrations/essay-evaluator/essay-evaluator.port.js';
import type { ParametricQuestionGenerator } from '../../../../integrations/parametric-generator/parametric-question.generator.js';
import type { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import type { ContentIngestionRepository } from '../../../content-ingestion/domain/repositories/content-ingestion.repository.js';
import { SupabaseAttemptsAdapter } from './supabase-attempt.adapter.js';

interface TestQuestionRow {
  id: string;
  module_id: string;
  competency_id: string;
  stimulus_id: string | null;
  question_type: 'single_choice';
  difficulty: 'medium';
  prompt_markdown: string;
  general_explanation: string;
  study_tip: string | null;
}

interface TestStimulusRow {
  id: string;
  title: string;
  content_type: 'table';
  body_markdown: string;
  source_citation: string | null;
  source_url: string | null;
  license: string | null;
}

function createHarness(params: {
  moduleSlug: string;
  defaultQuestionCount: number;
  attempts: Array<{ id: string; questionIds: string[] }>;
  questions: TestQuestionRow[];
  stimuli: TestStimulusRow[];
  syncTimeBudgetMs?: number;
  onSync?: (source: string, context?: GenerationContext) => TestQuestionRow[];
}) {
  const questions = [...params.questions];
  const stimuli = [...params.stimuli];
  const insertedAttemptItems: Array<{ attempt_id: string; question_id: string }> = [];
  const events: string[] = [];
  const modRow = {
    id: 'mod-1',
    slug: params.moduleSlug,
    name: 'Razonamiento Cuantitativo',
    category: 'generic',
    supports_essay: false,
    default_question_count: params.defaultQuestionCount,
    default_duration_minutes: 30,
  };

  const makeChain = (table: string) => {
    const eqFilters = new Map<string, unknown>();
    const inFilters = new Map<string, unknown[]>();
    let insertedRows: unknown = null;

    const resolveRows = (): unknown[] => {
      if (table === 'exam_attempts') {
        if (eqFilters.has('id')) {
          return [];
        }
        return params.attempts.map((a) => ({ id: a.id }));
      }
      if (table === 'attempt_items') {
        const requestedAttemptIds = inFilters.get('attempt_id') as string[] | undefined;
        if (requestedAttemptIds) {
          return params.attempts
            .filter((a) => requestedAttemptIds.includes(a.id))
            .flatMap((a) => a.questionIds.map((qId) => ({ attempt_id: a.id, question_id: qId })));
        }
        return insertedAttemptItems;
      }
      if (table === 'questions') {
        const ids = inFilters.get('id') as string[] | undefined;
        return ids ? questions.filter((q) => ids.includes(q.id)) : questions;
      }
      if (table === 'stimuli') {
        const ids = inFilters.get('id') as string[] | undefined;
        return ids ? stimuli.filter((s) => ids.includes(s.id)) : stimuli;
      }
      if (table === 'question_options') {
        const qIds = inFilters.get('question_id') as string[] | undefined;
        const target = qIds ?? questions.map((q) => q.id);
        return target.flatMap((qId) => [
          { id: `${qId}-a`, question_id: qId, label: 'A', content_markdown: 'A', is_correct: true, explanation: 'ok', sort_order: 1 },
        ]);
      }
      if (table === 'competencies') {
        return [{ id: 'comp-1', name: 'Formulación y ejecución', affirmation: 'af' }];
      }
      if (table === 'study_resources') {
        return [];
      }
      return [];
    };

    const resolveSingle = () => {
      if (table === 'exam_modules') return modRow;
      if (table === 'exam_attempts' && insertedRows) {
        return {
          id: 'new-attempt-1',
          user_id: 'user-1',
          module_id: 'mod-1',
          parent_attempt_id: null,
          mode: 'random',
          status: 'in_progress',
          total_questions: (insertedRows as { total_questions: number }).total_questions,
          correct_count: 0,
          score_percentage: 0,
          duration_seconds: 0,
          time_limit_seconds: 1800,
          started_at: '2026-12-28T00:00:00.000Z',
          completed_at: null,
        };
      }
      return null;
    };

    const promise = Promise.resolve().then(() => ({ data: resolveRows(), error: null }));
    const builder = Object.assign(promise, {
      select: () => builder,
      eq: (col: string, val: unknown) => {
        eqFilters.set(col, val);
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        inFilters.set(col, vals);
        return builder;
      },
      order: () => builder,
      limit: () => builder,
      insert: (payload: unknown) => {
        if (table === 'attempt_items' && Array.isArray(payload)) {
          events.push('attempt_inserted');
          insertedAttemptItems.push(...(payload as Array<{ attempt_id: string; question_id: string }>));
        } else {
          insertedRows = payload;
        }
        return builder;
      },
      maybeSingle: () => Promise.resolve({ data: resolveSingle(), error: null }),
      single: () => Promise.resolve({ data: resolveSingle(), error: null }),
    });
    return builder;
  };

  const supabaseService = {
    getAdminClient: () => ({ from: (table: string) => makeChain(table) }),
  } as unknown as SupabaseService;

  const configService = {
    get: vi.fn((key: string) => {
      if (key === 'RAZONAMIENTO_CUANTITATIVO_MIN_BANK_SIZE') return params.defaultQuestionCount;
      if (key === 'RAZONAMIENTO_CUANTITATIVO_AUTO_GENERATE') return true;
      if (key === 'ATTEMPT_SYNC_TIME_BUDGET_MS') return params.syncTimeBudgetMs;
      return undefined;
    }),
  } as unknown as ConfigService;

  const generateBatchForModule = vi.fn().mockReturnValue({ stimuli: [], questions: [] });
  const parametricGenerator = {
    supports: vi.fn().mockReturnValue(true),
    generateBatchForModule,
  } as unknown as ParametricQuestionGenerator;

  const essayEvaluator = {} as unknown as EssayEvaluatorPort;
  const aiGenerator = {
    isConfigured: vi.fn().mockReturnValue(true),
  } as unknown as AiQuestionGeneratorPort;

  const syncPublicSource = vi.fn(
    (source: string, _mod: string, _count: number, _user: string, context?: GenerationContext) => {
      events.push(`sync:${source}`);
      const added = params.onSync ? params.onSync(source, context) : [];
      questions.push(...added);
      return Promise.resolve({
        sourceName: source,
        moduleSlug: params.moduleSlug,
        itemsCreated: added.length,
        itemsSkipped: 0,
      });
    },
  );

  const ingestionRepo = {
    syncPublicSource,
    importPayload: vi.fn().mockResolvedValue({ itemsCreated: 0, itemsSkipped: 0 }),
  } as unknown as ContentIngestionRepository;

  const adapter = new SupabaseAttemptsAdapter(
    supabaseService,
    configService,
    parametricGenerator,
    essayEvaluator,
    aiGenerator,
    ingestionRepo,
  );

  return { adapter, insertedAttemptItems, syncPublicSource, generateBatchForModule, events };
}

function makeQ(id: string, prompt: string, stimulusId: string | null = null): TestQuestionRow {
  return {
    id,
    module_id: 'mod-1',
    competency_id: 'comp-1',
    stimulus_id: stimulusId,
    question_type: 'single_choice',
    difficulty: 'medium',
    prompt_markdown: prompt,
    general_explanation: 'Explicación',
    study_tip: null,
  };
}

describe('SupabaseAttemptsAdapter (full-history anti-repetition)', () => {
  it('consults more than 10 past attempts and avoids city/template clones from oldest attempts', async () => {
    // 15 past attempts (old attempt #15 contains wind-speed Cali)
    const attempts = Array.from({ length: 15 }, (_, idx) => ({
      id: `att-${idx + 1}`,
      questionIds: [`old-q-${idx + 1}`],
    }));
    const pastQuestions = attempts.map((a, idx) =>
      makeQ(
        a.questionIds[0]!,
        idx === 14
          ? 'Analiza la velocidad máxima del viento registrada en la estación.'
          : `Pregunta histórica única número ${idx + 1} sobre tema distinto ${idx + 1}.`,
        idx === 14 ? 'stim-cali' : null,
      ),
    );
    const stimuli: TestStimulusRow[] = [
      {
        id: 'stim-cali',
        title: 'Velocidad máxima diaria del viento en Cali (12-23 a 12-27)',
        content_type: 'table',
        body_markdown: 'tabla',
        source_citation: null,
        source_url: null,
        license: null,
      },
      {
        id: 'stim-ctg',
        title: 'Velocidad máxima diaria del viento en Cartagena (12-23 a 12-27)',
        content_type: 'table',
        body_markdown: 'tabla',
        source_citation: null,
        source_url: null,
        license: null,
      },
    ];
    const bankQuestions = [
      ...pastQuestions,
      makeQ('clone-ctg', 'Determina el comportamiento del viento registrado en Cartagena.', 'stim-ctg'),
      makeQ('fresh-a', 'Calcula el caudal óptimo de una bomba centrífuga en una planta térmica.'),
      makeQ('fresh-b', 'Estima la desviación estándar de los tiempos de compilación en integración continua.'),
      makeQ('fresh-c', 'Determina el punto de equilibrio en unidades de una línea de empaque biodegradable.'),
      makeQ('fresh-d', 'Evalúa la probabilidad condicional de falla en una red de fibra óptica suburbana.'),
    ];

    const { adapter, insertedAttemptItems, syncPublicSource, generateBatchForModule } = createHarness({
      moduleSlug: 'razonamiento-cuantitativo',
      defaultQuestionCount: 2,
      attempts,
      questions: bankQuestions,
      stimuli,
    });

    await adapter.startRandomAttempt('user-1', 'razonamiento-cuantitativo', 2);

    const servedIds = insertedAttemptItems.map((item) => item.question_id);
    expect(servedIds).toHaveLength(2);
    for (const id of servedIds) {
      expect(['fresh-a', 'fresh-b', 'fresh-c', 'fresh-d']).toContain(id);
    }
    expect(servedIds).not.toContain('clone-ctg');
    expect(generateBatchForModule).not.toHaveBeenCalled();
    expect(syncPublicSource).not.toHaveBeenCalled();
  });

  it('synchronously calls ai_expert with full historical context when fresh questions are insufficient', async () => {
    const attempts = [
      { id: 'att-1', questionIds: ['seen-1'] },
      { id: 'att-2', questionIds: ['seen-2'] },
    ];
    const questions = [
      makeQ('seen-1', 'Pregunta previa sobre energía hidráulica en Antioquia.', 's-1'),
      makeQ('seen-2', 'Pregunta previa sobre PIB per cápita en Perú.', 's-2'),
    ];
    const stimuli: TestStimulusRow[] = [
      {
        id: 's-1',
        title: 'Generación hidráulica anual en Antioquia',
        content_type: 'table',
        body_markdown: 't',
        source_citation: null,
        source_url: null,
        license: null,
      },
      {
        id: 's-2',
        title: 'PIB per cápita (USD corrientes) en Perú (2021–2025)',
        content_type: 'table',
        body_markdown: 't',
        source_citation: null,
        source_url: null,
        license: null,
      },
    ];

    const capturedContexts: Array<GenerationContext | undefined> = [];
    const { adapter, insertedAttemptItems, syncPublicSource, events } = createHarness({
      moduleSlug: 'razonamiento-cuantitativo',
      defaultQuestionCount: 2,
      attempts,
      questions,
      stimuli,
      onSync: (_source, ctx) => {
        capturedContexts.push(ctx);
        return [
          makeQ('gen-1', 'Calcula la eficiencia térmica de un intercambiador de calor industrial.'),
          makeQ('gen-2', 'Evalúa la probabilidad de fallo en paralelo de tres válvulas neumáticas.'),
        ];
      },
    });

    await adapter.startRandomAttempt('user-1', 'razonamiento-cuantitativo', 2);

    const beforeAttempt = events.slice(0, events.indexOf('attempt_inserted'));
    expect(beforeAttempt).toEqual(['sync:ai_expert']);
    expect(syncPublicSource).toHaveBeenCalled();
    expect(syncPublicSource.mock.calls[0]?.[0]).toBe('ai_expert');
    expect(capturedContexts[0]?.previousStimulusTitles).toContain(
      'Generación hidráulica anual en Antioquia',
    );
    expect(capturedContexts[0]?.previousStimulusTitles).toContain(
      'PIB per cápita (USD corrientes) en Perú (2021–2025)',
    );
    expect(insertedAttemptItems.map((i) => i.question_id).sort()).toEqual(['gen-1', 'gen-2']);
  });

  it('uses Fast-Start without blocking synchronously when a new user already has unseen questions', async () => {
    const stimuli: TestStimulusRow[] = [
      {
        id: 's-cali',
        title: 'Velocidad máxima diaria del viento en Cali (12-23 a 12-27)',
        content_type: 'table',
        body_markdown: 't',
        source_citation: null,
        source_url: null,
        license: null,
      },
      {
        id: 's-ctg',
        title: 'Velocidad máxima diaria del viento en Cartagena (12-23 a 12-27)',
        content_type: 'table',
        body_markdown: 't',
        source_citation: null,
        source_url: null,
        license: null,
      },
    ];
    const questions = [
      makeQ('u-1', 'Analiza el viento registrado en Cali durante la última semana.', 's-cali'),
      makeQ('u-2', 'Analiza el viento registrado en Cartagena durante la última semana.', 's-ctg'),
      makeQ('u-3', 'Calcula la eficiencia de una turbina hidráulica en una planta de ingeniería.'),
    ];

    const { adapter, insertedAttemptItems, events } = createHarness({
      moduleSlug: 'razonamiento-cuantitativo',
      defaultQuestionCount: 2,
      attempts: [],
      questions,
      stimuli,
    });

    await adapter.startRandomAttempt('brand-new-user', 'razonamiento-cuantitativo', 2);

    const beforeAttempt = events.slice(0, events.indexOf('attempt_inserted'));
    expect(beforeAttempt).toEqual([]);
    expect(insertedAttemptItems).toHaveLength(2);
  });

  it('calls only ai_expert synchronously when unseen bank is exhausted and never blocks on slow external APIs', async () => {
    const questions = [
      makeQ('existing-1', 'Calcula el área total de un tanque cilíndrico industrial de almacenamiento.'),
    ];

    const { adapter, insertedAttemptItems, events } = createHarness({
      moduleSlug: 'razonamiento-cuantitativo',
      defaultQuestionCount: 5,
      attempts: [],
      questions,
      stimuli: [],
      onSync: () => [
        makeQ('gen-fast-1', 'Determina el factor de potencia de una subestación eléctrica industrial.'),
      ],
    });

    await adapter.startRandomAttempt('user-1', 'razonamiento-cuantitativo', 5);

    const beforeAttempt = events.slice(0, events.indexOf('attempt_inserted'));
    expect(beforeAttempt).toEqual(['sync:ai_expert']);
    expect(insertedAttemptItems.length).toBeGreaterThanOrEqual(2);
  });
});
