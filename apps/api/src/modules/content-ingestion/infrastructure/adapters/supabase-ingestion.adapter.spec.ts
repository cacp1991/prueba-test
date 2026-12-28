import type { ImportContentPayloadDto } from '@app/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PublicSourcesRegistry } from '../../../../integrations/public-sources/public-sources.registry.js';
import type { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import { SupabaseIngestionAdapter } from './supabase-ingestion.adapter.js';

interface RecordedCall {
  table: string;
  op: 'select' | 'insert';
  payload?: unknown;
}

function createIngestionHarness(options?: {
  existingPrompts?: string[];
  existingFingerprints?: string[];
  existingResourceUrls?: string[];
  failBatchQuestionInsertOnce?: boolean;
}) {
  const calls: RecordedCall[] = [];
  let failBatchOnce = options?.failBatchQuestionInsertOnce ?? false;
  let stimSeq = 0;
  let qSeq = 0;

  const makeChain = (table: string) => {
    let op: 'select' | 'insert' = 'select';
    let payload: unknown;
    const inFilters = new Map<string, unknown[]>();

    const execute = () => {
      if (table === 'exam_modules') {
        return { data: { id: 'mod-1', slug: 'lectura-critica' }, error: null };
      }
      if (table === 'competencies') {
        return {
          data: [{ id: 'comp-1', name: 'Articulación global' }],
          error: null,
        };
      }
      if (table === 'stimuli' && op === 'insert') {
        const rows = Array.isArray(payload) ? payload : [payload];
        const inserted = rows.map(() => ({ id: `stim-${(stimSeq += 1)}` }));
        return { data: Array.isArray(payload) ? inserted : inserted[0], error: null };
      }
      if (table === 'questions' && op === 'select') {
        const fpFilter = inFilters.get('fingerprint') as string[] | undefined;
        if (fpFilter) {
          const existing = (options?.existingFingerprints ?? []).filter((fp) =>
            fpFilter.includes(fp),
          );
          return { data: existing.map((fp) => ({ fingerprint: fp })), error: null };
        }
        return {
          data: (options?.existingPrompts ?? []).map((p) => ({ prompt_markdown: p })),
          error: null,
        };
      }
      if (table === 'questions' && op === 'insert') {
        if (Array.isArray(payload)) {
          if (failBatchOnce) {
            failBatchOnce = false;
            return { data: null, error: { message: 'duplicate key value violates unique constraint' } };
          }
          const rows = payload as Array<{ fingerprint: string }>;
          return {
            data: rows.map((row) => ({ id: `q-${(qSeq += 1)}`, fingerprint: row.fingerprint })),
            error: null,
          };
        }
        const single = payload as { fingerprint: string };
        return {
          data: { id: `q-${(qSeq += 1)}`, fingerprint: single.fingerprint },
          error: null,
        };
      }
      if (table === 'question_options' && op === 'insert') {
        return { data: null, error: null };
      }
      if (table === 'study_resources' && op === 'select') {
        const urls = inFilters.get('url') as string[] | undefined;
        const existing = (options?.existingResourceUrls ?? []).filter((u) =>
          (urls ?? []).includes(u),
        );
        return { data: existing.map((u) => ({ url: u })), error: null };
      }
      if (table === 'study_resources' && op === 'insert') {
        return { data: null, error: null };
      }
      if (table === 'content_ingestion_logs' && op === 'insert') {
        return { data: null, error: null };
      }
      return { data: [], error: null };
    };

    const builder = Object.assign(
      Promise.resolve().then(() => execute()),
      {
        select: () => {
          if (op !== 'insert') {
            op = 'select';
            calls.push({ table, op: 'select' });
          }
          return builder;
        },
        insert: (data: unknown) => {
          op = 'insert';
          payload = data;
          calls.push({ table, op: 'insert', payload: data });
          return builder;
        },
        eq: () => builder,
        in: (col: string, vals: unknown[]) => {
          inFilters.set(col, vals);
          return builder;
        },
        maybeSingle: () => Promise.resolve(execute()),
        single: () => Promise.resolve(execute()),
      },
    );
    return builder;
  };

  const supabaseService = {
    getAdminClient: () => ({ from: (table: string) => makeChain(table) }),
  } as unknown as SupabaseService;

  const registry = {
    fetch: vi.fn(),
  } as unknown as PublicSourcesRegistry;

  const adapter = new SupabaseIngestionAdapter(supabaseService, registry);
  return { adapter, calls };
}

function buildPayload(): ImportContentPayloadDto {
  return {
    moduleSlug: 'lectura-critica',
    stimuli: [
      {
        clientKey: 's1',
        title: 'Estímulo 1',
        contentType: 'text',
        bodyMarkdown: 'Texto uno.',
      },
      {
        clientKey: 's2',
        title: 'Estímulo 2',
        contentType: 'text',
        bodyMarkdown: 'Texto dos.',
      },
    ],
    questions: [
      {
        competencyName: 'Articulación global',
        stimulusKey: 's1',
        questionType: 'single_choice',
        difficulty: 'medium',
        promptMarkdown: 'Pregunta repetida por prompt',
        generalExplanation: 'Exp',
        origin: 'public_api',
        fingerprint: 'fp-dup-prompt',
        options: [],
      },
      {
        competencyName: 'Articulación global',
        stimulusKey: 's1',
        questionType: 'single_choice',
        difficulty: 'medium',
        promptMarkdown: 'Pregunta con fingerprint ya existente',
        generalExplanation: 'Exp',
        origin: 'public_api',
        fingerprint: 'fp-existing',
        options: [],
      },
      {
        competencyName: 'Articulación global',
        stimulusKey: 's1',
        questionType: 'single_choice',
        difficulty: 'medium',
        promptMarkdown: 'Pregunta nueva uno',
        generalExplanation: 'Exp 1',
        origin: 'public_api',
        fingerprint: 'fp-new-1',
        options: [
          { label: 'A', contentMarkdown: 'Op A1', isCorrect: true, explanation: 'ok' },
          { label: 'B', contentMarkdown: 'Op B1', isCorrect: false, explanation: 'no' },
        ],
      },
      {
        competencyName: 'Articulación global',
        stimulusKey: 's2',
        questionType: 'single_choice',
        difficulty: 'high',
        promptMarkdown: 'Pregunta nueva dos',
        generalExplanation: 'Exp 2',
        origin: 'public_api',
        fingerprint: 'fp-new-2',
        options: [
          { label: 'A', contentMarkdown: 'Op A2', isCorrect: true, explanation: 'ok' },
          { label: 'B', contentMarkdown: 'Op B2', isCorrect: false, explanation: 'no' },
        ],
      },
    ],
    resources: [
      {
        title: 'Recurso existente',
        resourceType: 'reading',
        url: 'https://example.org/existing',
        authorOrSource: 'OpenAlex',
        license: 'Open Access',
        summary: 'Resumen',
      },
      {
        title: 'Recurso nuevo',
        resourceType: 'reading',
        url: 'https://example.org/new',
        authorOrSource: 'OpenAlex',
        license: 'Open Access',
        summary: 'Resumen nuevo',
      },
    ],
  };
}

describe('SupabaseIngestionAdapter (batch persistence)', () => {
  it('batch inserts stimuli, questions, options, and resources while deduplicating prompts, fingerprints, and URLs', async () => {
    const { adapter, calls } = createIngestionHarness({
      existingPrompts: ['pregunta repetida por prompt'],
      existingFingerprints: ['fp-existing'],
      existingResourceUrls: ['https://example.org/existing'],
    });

    const result = await adapter.importPayload(buildPayload(), 'openalex', 'user-1');

    // 2 preguntas nuevas + 1 recurso nuevo = 3 creados; 2 preguntas + 1 recurso = 3 omitidos.
    expect(result.itemsCreated).toBe(3);
    expect(result.itemsSkipped).toBe(3);
    expect(result.status).toBe('partial');

    const stimuliInserts = calls.filter((c) => c.table === 'stimuli' && c.op === 'insert');
    const questionInserts = calls.filter((c) => c.table === 'questions' && c.op === 'insert');
    const optionInserts = calls.filter((c) => c.table === 'question_options' && c.op === 'insert');
    const resourceInserts = calls.filter((c) => c.table === 'study_resources' && c.op === 'insert');

    expect(stimuliInserts).toHaveLength(1);
    expect(Array.isArray(stimuliInserts[0]?.payload)).toBe(true);
    expect(questionInserts).toHaveLength(1);
    expect(questionInserts[0]?.payload).toHaveLength(2);
    expect(optionInserts).toHaveLength(1);
    expect(optionInserts[0]?.payload).toHaveLength(4);
    expect(resourceInserts).toHaveLength(1);
    expect(resourceInserts[0]?.payload).toHaveLength(1);
  });

  it('falls back to per-question inserts when the batch question insert fails', async () => {
    const { adapter, calls } = createIngestionHarness({
      failBatchQuestionInsertOnce: true,
    });

    const result = await adapter.importPayload(buildPayload(), 'openalex', 'user-1');

    // Sin existentes en BD, las 4 preguntas + 2 recursos se insertan (vía fallback individual para preguntas).
    expect(result.itemsCreated).toBe(6);
    expect(result.itemsSkipped).toBe(0);
    expect(result.status).toBe('success');

    const questionInserts = calls.filter((c) => c.table === 'questions' && c.op === 'insert');
    // 1 batch fallido + 4 inserts individuales.
    expect(questionInserts).toHaveLength(5);
  });
});
