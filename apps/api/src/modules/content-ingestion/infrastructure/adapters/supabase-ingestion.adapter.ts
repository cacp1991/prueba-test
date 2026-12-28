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

    // Fetch competencies lookup
    const { data: compsData } = await admin
      .from('competencies')
      .select('id, name')
      .eq('module_id', moduleId);
    const compMap = new Map<string, string>();
    for (const c of (compsData ?? []) as Array<{ id: string; name: string }>) {
      compMap.set(c.name.toLowerCase(), c.id);
    }
    const fallbackCompId = ((compsData ?? [])[0] as { id?: string } | undefined)?.id;

    // Insert stimuli
    const stimulusMap = new Map<string, string>();
    for (const stimulus of payload.stimuli ?? []) {
      const { data: insertedStim, error: stimErr } = await admin
        .from('stimuli')
        .insert({
          module_id: moduleId,
          title: stimulus.title,
          content_type: stimulus.contentType,
          body_markdown: stimulus.bodyMarkdown,
          source_citation: stimulus.sourceCitation ?? null,
          source_url: stimulus.sourceUrl ?? null,
          license: stimulus.license ?? null,
        })
        .select('id')
        .single();

      if (!stimErr && insertedStim && stimulus.clientKey) {
        stimulusMap.set(stimulus.clientKey, insertedStim.id as string);
      }
    }

    // Preload active prompts in this module to block verbatim duplicates even with a new fingerprint.
    const normalizePromptKey = (text: string): string =>
      text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
    const { data: existingPromptsData } = await admin
      .from('questions')
      .select('prompt_markdown')
      .eq('module_id', moduleId)
      .eq('is_active', true);
    const existingNormalizedPrompts = new Set(
      ((existingPromptsData ?? []) as Array<{ prompt_markdown: string }>).map((row) =>
        normalizePromptKey(row.prompt_markdown),
      ),
    );

    // Insert questions + options (deduplicated by fingerprint and normalized prompt)
    for (const q of payload.questions ?? []) {
      const promptKey = normalizePromptKey(q.promptMarkdown);
      if (existingNormalizedPrompts.has(promptKey)) {
        itemsSkipped += 1;
        continue;
      }

      const { data: existingQ } = await admin
        .from('questions')
        .select('id')
        .eq('fingerprint', q.fingerprint)
        .maybeSingle();

      if (existingQ) {
        itemsSkipped += 1;
        continue;
      }

      const competencyId = compMap.get(q.competencyName.toLowerCase()) ?? fallbackCompId;
      if (!competencyId) {
        itemsSkipped += 1;
        continue;
      }

      const stimulusId = q.stimulusKey ? (stimulusMap.get(q.stimulusKey) ?? null) : null;
      const { data: insertedQ, error: qErr } = await admin
        .from('questions')
        .insert({
          module_id: moduleId,
          competency_id: competencyId,
          stimulus_id: stimulusId,
          question_type: q.questionType,
          difficulty: q.difficulty,
          prompt_markdown: q.promptMarkdown,
          general_explanation: q.generalExplanation,
          study_tip: q.studyTip ?? null,
          origin: q.origin ?? 'curated',
          fingerprint: q.fingerprint,
        })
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
      existingNormalizedPrompts.add(promptKey);
      itemsCreated += 1;
    }

    // Insert study resources (skip duplicate URL per module)
    for (const res of payload.resources ?? []) {
      const { data: existingRes } = await admin
        .from('study_resources')
        .select('id')
        .eq('module_id', moduleId)
        .eq('url', res.url)
        .maybeSingle();

      if (existingRes) {
        itemsSkipped += 1;
        continue;
      }

      const { error: resErr } = await admin.from('study_resources').insert({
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
      });

      if (resErr) itemsSkipped += 1;
      else itemsCreated += 1;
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
