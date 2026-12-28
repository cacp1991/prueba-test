import { Injectable } from '@nestjs/common';
import type {
  ImportContentPayloadDto,
  IngestionResultDto,
  PublicSourceName,
} from '@app/shared';
import {
  filterNovelQuestions,
  type GenerationContext,
} from '../../../../integrations/ai-generator/question-similarity.util.js';
import { PublicSourcesRegistry } from '../../../../integrations/public-sources/public-sources.registry.js';
import { NotFoundDomainError } from '../../../../shared/domain/errors/domain.error.js';
import { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import type { ContentIngestionRepository } from '../../domain/repositories/content-ingestion.repository.js';

@Injectable()
export class SupabaseIngestionAdapter implements ContentIngestionRepository {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly publicSourcesRegistry: PublicSourcesRegistry,
  ) {}

  async importPayload(
    payload: ImportContentPayloadDto,
    sourceName: string,
    triggeredBy: string | null,
  ): Promise<IngestionResultDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: modData, error: modErr } = await admin
      .from('exam_modules')
      .select('id, slug')
      .eq('slug', payload.moduleSlug)
      .maybeSingle();

    if (modErr) throw new Error(modErr.message);
    if (!modData) throw new NotFoundDomainError(`Module "${payload.moduleSlug}" not found.`);

    const moduleId = modData.id as string;
    let itemsCreated = 0;
    let itemsSkipped = 0;

    // Fetch competencies lookup and active prompts in parallel
    const normalizePromptKey = (text: string): string =>
      text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

    const [{ data: compsData }, { data: existingPromptsData }] = await Promise.all([
      admin.from('competencies').select('id, name').eq('module_id', moduleId),
      admin
        .from('questions')
        .select('prompt_markdown')
        .eq('module_id', moduleId)
        .eq('is_active', true),
    ]);

    const compMap = new Map<string, string>();
    for (const c of (compsData ?? []) as Array<{ id: string; name: string }>) {
      compMap.set(c.name.toLowerCase(), c.id);
    }
    const fallbackCompId = ((compsData ?? [])[0] as { id?: string } | undefined)?.id;

    const existingNormalizedPrompts = new Set(
      ((existingPromptsData ?? []) as Array<{ prompt_markdown: string }>).map((row) =>
        normalizePromptKey(row.prompt_markdown),
      ),
    );

    // Batch insert stimuli (with safe individual fallback on error)
    const stimuliInput = payload.stimuli ?? [];
    const stimulusMap = new Map<string, string>();
    if (stimuliInput.length > 0) {
      const stimuliRows = stimuliInput.map((stimulus) => ({
        module_id: moduleId,
        title: stimulus.title,
        content_type: stimulus.contentType,
        body_markdown: stimulus.bodyMarkdown,
        source_citation: stimulus.sourceCitation ?? null,
        source_url: stimulus.sourceUrl ?? null,
        license: stimulus.license ?? null,
      }));
      const { data: insertedStimuli, error: batchStimErr } = await admin
        .from('stimuli')
        .insert(stimuliRows)
        .select('id');

      if (
        !batchStimErr &&
        Array.isArray(insertedStimuli) &&
        insertedStimuli.length === stimuliInput.length
      ) {
        insertedStimuli.forEach((row, idx) => {
          const clientKey = stimuliInput[idx]?.clientKey;
          if (clientKey && row?.id) {
            stimulusMap.set(clientKey, row.id as string);
          }
        });
      } else {
        for (let idx = 0; idx < stimuliInput.length; idx += 1) {
          const stimulus = stimuliInput[idx]!;
          const { data: insertedStim, error: stimErr } = await admin
            .from('stimuli')
            .insert(stimuliRows[idx]!)
            .select('id')
            .single();

          if (!stimErr && insertedStim && stimulus.clientKey) {
            stimulusMap.set(stimulus.clientKey, insertedStim.id as string);
          }
        }
      }
    }

    // Deduplicate incoming questions by prompt, competency, and intra-batch fingerprint
    const questionsInput = payload.questions ?? [];
    const seenBatchFingerprints = new Set<string>();
    const prefilteredQuestions: typeof questionsInput = [];

    for (const q of questionsInput) {
      const promptKey = normalizePromptKey(q.promptMarkdown);
      const competencyId = compMap.get(q.competencyName.toLowerCase()) ?? fallbackCompId;
      if (
        !competencyId ||
        existingNormalizedPrompts.has(promptKey) ||
        seenBatchFingerprints.has(q.fingerprint)
      ) {
        itemsSkipped += 1;
        continue;
      }
      existingNormalizedPrompts.add(promptKey);
      seenBatchFingerprints.add(q.fingerprint);
      prefilteredQuestions.push(q);
    }

    // Batch check existing fingerprints in Supabase
    const existingFingerprints = new Set<string>();
    if (prefilteredQuestions.length > 0) {
      const uniqueFingerprints = prefilteredQuestions.map((q) => q.fingerprint);
      const { data: existingQs } = await admin
        .from('questions')
        .select('fingerprint')
        .in('fingerprint', uniqueFingerprints);
      for (const row of (existingQs ?? []) as Array<{ fingerprint: string }>) {
        if (row.fingerprint) existingFingerprints.add(row.fingerprint);
      }
    }

    const questionsToInsert = prefilteredQuestions.filter((q) => {
      if (existingFingerprints.has(q.fingerprint)) {
        itemsSkipped += 1;
        return false;
      }
      return true;
    });

    const buildQuestionRow = (q: (typeof questionsInput)[number]) => ({
      module_id: moduleId,
      competency_id: compMap.get(q.competencyName.toLowerCase()) ?? fallbackCompId!,
      stimulus_id: q.stimulusKey ? (stimulusMap.get(q.stimulusKey) ?? null) : null,
      question_type: q.questionType,
      difficulty: q.difficulty,
      prompt_markdown: q.promptMarkdown,
      general_explanation: q.generalExplanation,
      study_tip: q.studyTip ?? null,
      origin: q.origin ?? 'curated',
      fingerprint: q.fingerprint,
    });

    // Batch insert questions + options (with safe per-question fallback on conflict/error)
    if (questionsToInsert.length > 0) {
      const questionRows = questionsToInsert.map((q) => buildQuestionRow(q));
      const { data: insertedQs, error: batchQErr } = await admin
        .from('questions')
        .insert(questionRows)
        .select('id, fingerprint');

      if (!batchQErr && Array.isArray(insertedQs) && insertedQs.length > 0) {
        const idByFingerprint = new Map<string, string>();
        for (const row of insertedQs as Array<{ id: string; fingerprint: string }>) {
          if (row.id && row.fingerprint) {
            idByFingerprint.set(row.fingerprint, row.id);
          }
        }

        const allOptionRows: Array<{
          question_id: string;
          label: string;
          content_markdown: string;
          is_correct: boolean;
          explanation: string;
          sort_order: number;
        }> = [];

        for (const q of questionsToInsert) {
          const insertedId = idByFingerprint.get(q.fingerprint);
          if (!insertedId) {
            itemsSkipped += 1;
            continue;
          }
          itemsCreated += 1;
          q.options.forEach((opt, idx) => {
            allOptionRows.push({
              question_id: insertedId,
              label: opt.label,
              content_markdown: opt.contentMarkdown,
              is_correct: opt.isCorrect,
              explanation: opt.explanation,
              sort_order: idx + 1,
            });
          });
        }

        if (allOptionRows.length > 0) {
          await admin.from('question_options').insert(allOptionRows);
        }
      } else {
        for (const q of questionsToInsert) {
          const { data: insertedQ, error: qErr } = await admin
            .from('questions')
            .insert(buildQuestionRow(q))
            .select('id')
            .single();

          if (qErr || !insertedQ) {
            itemsSkipped += 1;
            continue;
          }

          if (q.options.length > 0) {
            await admin.from('question_options').insert(
              q.options.map((opt, idx) => ({
                question_id: insertedQ.id,
                label: opt.label,
                content_markdown: opt.contentMarkdown,
                is_correct: opt.isCorrect,
                explanation: opt.explanation,
                sort_order: idx + 1,
              })),
            );
          }
          itemsCreated += 1;
        }
      }
    }

    // Batch deduplicate & insert study resources (skip duplicate URL per module)
    const resourcesInput = payload.resources ?? [];
    if (resourcesInput.length > 0) {
      const seenBatchUrls = new Set<string>();
      const dedupedResources: typeof resourcesInput = [];
      for (const res of resourcesInput) {
        if (seenBatchUrls.has(res.url)) {
          itemsSkipped += 1;
          continue;
        }
        seenBatchUrls.add(res.url);
        dedupedResources.push(res);
      }

      const existingUrls = new Set<string>();
      if (dedupedResources.length > 0) {
        const { data: existingResRows } = await admin
          .from('study_resources')
          .select('url')
          .eq('module_id', moduleId)
          .in(
            'url',
            dedupedResources.map((r) => r.url),
          );
        for (const row of (existingResRows ?? []) as Array<{ url: string }>) {
          if (row.url) existingUrls.add(row.url);
        }
      }

      const resourcesToInsert = dedupedResources.filter((res) => {
        if (existingUrls.has(res.url)) {
          itemsSkipped += 1;
          return false;
        }
        return true;
      });

      if (resourcesToInsert.length > 0) {
        const resourceRows = resourcesToInsert.map((res) => ({
          module_id: moduleId,
          competency_id: res.competencyName
            ? (compMap.get(res.competencyName.toLowerCase()) ?? null)
            : null,
          title: res.title,
          resource_type: res.resourceType,
          url: res.url,
          author_or_source: res.authorOrSource,
          license: res.license,
          summary: res.summary,
          is_official: res.isOfficial ?? false,
        }));
        const { error: resErr } = await admin.from('study_resources').insert(resourceRows);
        if (resErr) itemsSkipped += resourcesToInsert.length;
        else itemsCreated += resourcesToInsert.length;
      }
    }

    const status = itemsCreated > 0 ? (itemsSkipped > 0 ? 'partial' : 'success') : 'partial';

    await admin.from('content_ingestion_logs').insert({
      module_id: moduleId,
      source_name: sourceName,
      status,
      items_created: itemsCreated,
      items_skipped: itemsSkipped,
      triggered_by: triggeredBy,
    });

    return {
      source: sourceName,
      moduleSlug: payload.moduleSlug,
      status,
      itemsCreated,
      itemsSkipped,
      message: `Ingestion finished: ${itemsCreated} created, ${itemsSkipped} skipped.`,
    };
  }

  async syncPublicSource(
    source: PublicSourceName,
    moduleSlug: string,
    count: number,
    triggeredBy: string | null,
    context?: GenerationContext,
  ): Promise<IngestionResultDto> {
    const batch = await this.publicSourcesRegistry.fetch(source, moduleSlug, count, context);
    const filtered = filterNovelQuestions(batch.questions, batch.stimuli, context);
    return this.importPayload(
      {
        moduleSlug,
        stimuli: filtered.stimuli,
        questions: filtered.questions,
        resources: batch.resources,
      },
      source,
      triggeredBy,
    );
  }
}
