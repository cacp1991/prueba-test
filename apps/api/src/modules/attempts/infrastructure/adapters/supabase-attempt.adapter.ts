import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AttemptComparisonDto,
  AttemptMode,
  AttemptQuestionDto,
  AttemptReviewDto,
  AttemptSessionDto,
  AttemptStatus,
  AttemptStimulusDto,
  CompetencyBreakdownDto,
  DifficultyLevel,
  EssayEvaluationDto,
  ModuleCategory,
  PublicSourceName,
  QuestionType,
  ResourceType,
  ReviewedOptionDto,
  ReviewedQuestionDto,
  SaveAnswerRequestDto,
  StimulusContentType,
  StudyResourceDto,
} from '@app/shared';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
  type GenerationContext,
} from '../../../../integrations/ai-generator/ai-generator.port.js';
import {
  deduplicateHistoryContext,
  filterNovelQuestions,
  isPromptTemplateRepeated,
  isTitleRepeated,
} from '../../../../integrations/ai-generator/question-similarity.util.js';
import {
  ESSAY_EVALUATOR_PORT,
  type EssayEvaluatorPort,
} from '../../../../integrations/essay-evaluator/essay-evaluator.port.js';
import { ParametricQuestionGenerator } from '../../../../integrations/parametric-generator/parametric-question.generator.js';
import { sanitizeDisplayText } from '../../../../integrations/quantitative-engine/quantitative-math.engine.js';
import {
  DomainError,
  NotFoundDomainError,
} from '../../../../shared/domain/errors/domain.error.js';
import { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import {
  CONTENT_INGESTION_REPOSITORY,
  type ContentIngestionRepository,
} from '../../../content-ingestion/domain/repositories/content-ingestion.repository.js';
import type {
  AttemptPdfPayload,
  AttemptsRepository,
} from '../../domain/repositories/attempt.repository.js';
import {
  ExamRandomizerService,
  type RandomizableQuestionCandidate,
} from '../../domain/services/exam-randomizer.service.js';

interface ModuleRow {
  id: string;
  slug: string;
  name: string;
  category: ModuleCategory;
  supports_essay: boolean;
  default_question_count: number;
  default_duration_minutes: number;
}

interface QuestionRow {
  id: string;
  module_id: string;
  competency_id: string;
  stimulus_id: string | null;
  question_type: QuestionType;
  difficulty: DifficultyLevel;
  prompt_markdown: string;
  general_explanation: string;
  study_tip: string | null;
}

interface OptionRow {
  id: string;
  question_id: string;
  label: string;
  content_markdown: string;
  is_correct: boolean;
  explanation: string;
  sort_order: number;
}

interface StimulusRow {
  id: string;
  title: string;
  content_type: StimulusContentType;
  body_markdown: string;
  source_citation: string | null;
  source_url: string | null;
  license: string | null;
}

interface CompetencyRow {
  id: string;
  name: string;
  affirmation: string;
}

interface AttemptRow {
  id: string;
  user_id: string;
  module_id: string;
  parent_attempt_id: string | null;
  mode: AttemptMode;
  status: AttemptStatus;
  total_questions: number;
  correct_count: number;
  score_percentage: number;
  duration_seconds: number;
  time_limit_seconds: number;
  started_at: string;
  completed_at: string | null;
}

interface AttemptItemRow {
  id: string;
  attempt_id: string;
  question_id: string;
  item_order: number;
  option_order: string[];
  selected_option_id: string | null;
  essay_response: string | null;
  essay_evaluation: EssayEvaluationDto | null;
  is_correct: boolean | null;
  time_spent_seconds: number;
}

interface ResourceRow {
  id: string;
  module_id: string;
  competency_id: string | null;
  title: string;
  resource_type: ResourceType;
  url: string;
  author_or_source: string;
  license: string;
  summary: string;
  is_official: boolean;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

@Injectable()
export class SupabaseAttemptsAdapter implements AttemptsRepository {
  private readonly randomizer = new ExamRandomizerService();
  private readonly logger = new Logger(SupabaseAttemptsAdapter.name);
  /** Evita ejecutar múltiples sincronizaciones externas en paralelo para el mismo módulo. */
  private readonly replenishInFlight = new Set<string>();

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly configService: ConfigService,
    private readonly parametricGenerator: ParametricQuestionGenerator,
    @Inject(ESSAY_EVALUATOR_PORT) private readonly essayEvaluator: EssayEvaluatorPort,
    @Inject(AI_QUESTION_GENERATOR_PORT) private readonly aiGenerator: AiQuestionGeneratorPort,
    @Inject(CONTENT_INGESTION_REPOSITORY) private readonly ingestionRepo: ContentIngestionRepository,
  ) {}

  async startRandomAttempt(
    userId: string,
    moduleSlug: string,
    requestedCount?: number,
  ): Promise<AttemptSessionDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: modData, error: modErr } = await admin
      .from('exam_modules')
      .select('id, slug, name, category, supports_essay, default_question_count, default_duration_minutes')
      .eq('slug', moduleSlug)
      .eq('is_active', true)
      .maybeSingle();

    if (modErr) throw new Error(modErr.message);
    if (!modData) throw new NotFoundDomainError(`Module "${moduleSlug}" not found.`);

    const mod = modData as ModuleRow;

    // 1. Consulta TODO el historial del usuario en este módulo (IDs, títulos y plantillas)
    //    antes de generar o seleccionar nuevas preguntas.
    const { seenQuestionIds, generationContext } = await this.loadUserModuleHistory(
      userId,
      mod.id,
    );

    // 2. Carga el banco activo del módulo con los títulos de sus estímulos.
    let { rows: candidateRows, titleByStimulusId } = await this.loadActiveCandidatesWithTitles(
      mod.id,
    );

    const lcMinBankSize = this.configService.get<number>('LECTURA_CRITICA_MIN_BANK_SIZE') ?? 20;
    const rcMinBankSize =
      this.configService.get<number>('RAZONAMIENTO_CUANTITATIVO_MIN_BANK_SIZE') ?? 20;
    const lcAutoGenerate = this.configService.get<boolean>('LECTURA_CRITICA_AUTO_GENERATE') ?? true;
    const rcAutoGenerate =
      this.configService.get<boolean>('RAZONAMIENTO_CUANTITATIVO_AUTO_GENERATE') ?? true;

    const defaultModuleCount =
      mod.slug === 'lectura-critica'
        ? Math.max(mod.default_question_count, lcMinBankSize)
        : mod.slug === 'razonamiento-cuantitativo'
          ? Math.max(mod.default_question_count, rcMinBankSize)
          : mod.default_question_count;
    const targetDesiredCount = requestedCount ?? defaultModuleCount;

    const autoReplenishEnabled =
      mod.slug === 'lectura-critica'
        ? lcAutoGenerate
        : mod.slug === 'razonamiento-cuantitativo'
          ? rcAutoGenerate
          : this.aiGenerator.isConfigured() || this.parametricGenerator.supports(mod.slug);

    if (candidateRows.length === 0 && !autoReplenishEnabled) {
      throw new DomainError(
        `No hay preguntas activas disponibles para el módulo "${mod.name}".`,
        'EMPTY_QUESTION_BANK',
        400,
      );
    }

    const toRandomizable = (
      rows: QuestionRow[],
      titles: Map<string, string>,
    ): RandomizableQuestionCandidate[] =>
      rows.map((q) => ({
        id: q.id,
        stimulusId: q.stimulus_id,
        optionIds: [],
        promptMarkdown: q.prompt_markdown,
        stimulusTitle: q.stimulus_id ? (titles.get(q.stimulus_id) ?? null) : null,
      }));

    let trulyFreshCount = this.countFreshUnique(
      toRandomizable(candidateRows, titleByStimulusId),
      seenQuestionIds,
      generationContext,
    );

    const preferredSources = this.getPreferredSourcesForModule(mod.slug);

    // 3. Si el banco no tiene suficientes preguntas REALMENTE nuevas (no vistas y sin clonar
    //    plantillas, ciudades, países ni monedas previas), genera síncronamente con un
    //    presupuesto máximo de tiempo ANTES de crear el intento.
    if (autoReplenishEnabled && trulyFreshCount < targetDesiredCount) {
      const syncTimeBudgetMs =
        this.configService.get<number>('ATTEMPT_SYNC_TIME_BUDGET_MS') ?? 15_000;
      const syncStartedAt = Date.now();
      const isBudgetExhausted = () => Date.now() - syncStartedAt >= syncTimeBudgetMs;

      let avoidContext: GenerationContext = {
        previousPrompts: [...generationContext.previousPrompts],
        previousStimulusTitles: [...generationContext.previousStimulusTitles],
      };
      const maxSyncRounds = mod.supports_essay ? 1 : 2;

      for (let round = 0; round < maxSyncRounds; round += 1) {
        if (isBudgetExhausted()) {
          this.logger.warn(
            `Sync fresh-generation budget (${syncTimeBudgetMs}ms) reached for ${mod.slug} before round ${round + 1}; delegating remainder to background replenish.`,
          );
          break;
        }
        const deficit = targetDesiredCount - trulyFreshCount;
        if (deficit <= 0) break;

        let createdInRound = 0;
        const countToRequest = mod.supports_essay ? 1 : Math.min(Math.max(deficit, 3), 5);

        for (const source of preferredSources) {
          if (isBudgetExhausted()) {
            this.logger.warn(
              `Sync fresh-generation budget (${syncTimeBudgetMs}ms) reached for ${mod.slug} before source ${source}; continuing attempt creation.`,
            );
            break;
          }
          if (source === 'ai_expert' && !this.aiGenerator.isConfigured()) {
            continue;
          }
          try {
            const result = await this.ingestionRepo.syncPublicSource(
              source,
              mod.slug,
              countToRequest,
              userId,
              avoidContext,
            );
            if (result.itemsCreated > 0) {
              createdInRound += result.itemsCreated;
              const prevIds = new Set(candidateRows.map((r) => r.id));
              const refreshed = await this.loadActiveCandidatesWithTitles(mod.id);
              candidateRows = refreshed.rows;
              titleByStimulusId = refreshed.titleByStimulusId;

              const newPrompts: string[] = [];
              const newTitles: string[] = [];
              for (const row of candidateRows) {
                if (prevIds.has(row.id)) continue;
                if (row.prompt_markdown) newPrompts.push(sanitizeDisplayText(row.prompt_markdown));
                const stimTitle = row.stimulus_id ? titleByStimulusId.get(row.stimulus_id) : undefined;
                if (stimTitle) newTitles.push(sanitizeDisplayText(stimTitle));
              }
              avoidContext = deduplicateHistoryContext(
                [...newPrompts, ...avoidContext.previousPrompts],
                [...newTitles, ...avoidContext.previousStimulusTitles],
              );

              trulyFreshCount = this.countFreshUnique(
                toRandomizable(candidateRows, titleByStimulusId),
                seenQuestionIds,
                generationContext,
              );
              if (trulyFreshCount >= targetDesiredCount) break;
              if (Date.now() - syncStartedAt >= Math.floor(syncTimeBudgetMs * 0.6)) {
                break;
              }
            }
          } catch (err) {
            this.logger.warn(
              `Sync fresh-generation via ${source} failed for ${mod.slug}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }

        // Respaldo paramétrico filtrado SOLO si IA y fuentes abiertas no crearon ítems nuevos en esta ronda.
        if (createdInRound === 0 && this.parametricGenerator.supports(mod.slug)) {
          const fallbackBatch = this.parametricGenerator.generateBatchForModule(
            mod.slug,
            Math.min(Math.max(deficit, 3), 8),
          );
          const filteredFallback = filterNovelQuestions(
            fallbackBatch.questions,
            fallbackBatch.stimuli,
            avoidContext,
          );
          if (filteredFallback.questions.length > 0) {
            const imported = await this.ingestionRepo.importPayload(
              {
                moduleSlug: mod.slug,
                stimuli: filteredFallback.stimuli,
                questions: filteredFallback.questions,
              },
              'parametric',
              userId,
            );
            if (imported.itemsCreated > 0) {
              createdInRound += imported.itemsCreated;
              const refreshed = await this.loadActiveCandidatesWithTitles(mod.id);
              candidateRows = refreshed.rows;
              titleByStimulusId = refreshed.titleByStimulusId;
              trulyFreshCount = this.countFreshUnique(
                toRandomizable(candidateRows, titleByStimulusId),
                seenQuestionIds,
                generationContext,
              );
            }
          }
        }

        if (createdInRound === 0) {
          break;
        }
      }
    }

    if (candidateRows.length === 0) {
      throw new DomainError(
        `No hay preguntas activas disponibles para el módulo "${mod.name}".`,
        'EMPTY_QUESTION_BANK',
        400,
      );
    }

    const questionIds = candidateRows.map((q) => q.id);

    const optionsRes = await admin
      .from('question_options')
      .select('id, question_id')
      .in('question_id', questionIds);

    const optionIdsByQ = new Map<string, string[]>();
    for (const opt of (optionsRes.data ?? []) as Array<{ id: string; question_id: string }>) {
      const list = optionIdsByQ.get(opt.question_id) ?? [];
      list.push(opt.id);
      optionIdsByQ.set(opt.question_id, list);
    }

    const targetCount = Math.min(targetDesiredCount, candidateRows.length);

    const selected = this.randomizer.selectForAttempt(
      candidateRows.map((q) => ({
        id: q.id,
        stimulusId: q.stimulus_id,
        optionIds: optionIdsByQ.get(q.id) ?? [],
        promptMarkdown: q.prompt_markdown,
        stimulusTitle: q.stimulus_id ? (titleByStimulusId.get(q.stimulus_id) ?? null) : null,
      })),
      targetCount,
      seenQuestionIds,
      generationContext,
    );

    const timeLimitSeconds = mod.default_duration_minutes * 60;
    const { data: attemptData, error: attemptErr } = await admin
      .from('exam_attempts')
      .insert({
        user_id: userId,
        module_id: mod.id,
        mode: 'random',
        status: 'in_progress',
        total_questions: selected.length,
        time_limit_seconds: timeLimitSeconds,
      })
      .select('*')
      .single();

    if (attemptErr || !attemptData) {
      throw new Error(attemptErr?.message ?? 'Failed to create exam attempt.');
    }

    const attempt = attemptData as AttemptRow;
    const itemsToInsert = selected.map((item, idx) => ({
      attempt_id: attempt.id,
      question_id: item.questionId,
      item_order: idx + 1,
      option_order: item.optionOrder,
    }));

    const { error: itemsErr } = await admin.from('attempt_items').insert(itemsToInsert);
    if (itemsErr) throw new Error(itemsErr.message);

    // 4. Si el colchón de preguntas inéditas para el PRÓXIMO intento queda corto,
    //    repone en segundo plano excluyendo también lo recién servido en este intento.
    if (autoReplenishEnabled && trulyFreshCount - selected.length < targetCount) {
      const selectedIdSet = new Set(selected.map((s) => s.questionId));
      const servedPrompts: string[] = [];
      const servedTitles: string[] = [];
      for (const row of candidateRows) {
        if (!selectedIdSet.has(row.id)) continue;
        if (row.prompt_markdown) servedPrompts.push(sanitizeDisplayText(row.prompt_markdown));
        const stimTitle = row.stimulus_id ? titleByStimulusId.get(row.stimulus_id) : undefined;
        if (stimTitle) servedTitles.push(sanitizeDisplayText(stimTitle));
      }
      const nextAttemptContext = deduplicateHistoryContext(
        [...servedPrompts, ...generationContext.previousPrompts],
        [...servedTitles, ...generationContext.previousStimulusTitles],
      );
      const maxSourcesToSync = trulyFreshCount < targetDesiredCount ? 2 : 1;
      this.scheduleBackgroundReplenish(
        mod.slug,
        preferredSources,
        maxSourcesToSync,
        userId,
        nextAttemptContext,
      );
    }

    return this.buildSessionDto(attempt, mod);
  }

  async getAttempt(
    attemptId: string,
    userId: string,
  ): Promise<AttemptSessionDto | AttemptReviewDto> {
    const { attempt, mod } = await this.loadOwnedAttempt(attemptId, userId);
    if (attempt.status === 'completed') {
      return this.buildReviewDto(attempt, mod);
    }
    return this.buildSessionDto(attempt, mod);
  }

  async saveAnswer(
    attemptId: string,
    userId: string,
    payload: SaveAnswerRequestDto,
  ): Promise<{ saved: boolean; itemId: string }> {
    const { attempt } = await this.loadOwnedAttempt(attemptId, userId);
    if (attempt.status !== 'in_progress') {
      throw new DomainError('Cannot modify answers of a completed attempt.', 'ATTEMPT_CLOSED', 400);
    }

    const admin = this.supabaseService.getAdminClient();
    const updateData: Record<string, unknown> = {
      answered_at: new Date().toISOString(),
    };
    if (payload.selectedOptionId !== undefined) {
      updateData['selected_option_id'] = payload.selectedOptionId;
    }
    if (payload.essayResponse !== undefined) {
      updateData['essay_response'] = payload.essayResponse;
    }
    if (payload.timeSpentSeconds !== undefined) {
      updateData['time_spent_seconds'] = Math.max(0, Math.round(payload.timeSpentSeconds));
    }

    const { data, error } = await admin
      .from('attempt_items')
      .update(updateData)
      .eq('id', payload.itemId)
      .eq('attempt_id', attemptId)
      .select('id')
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new NotFoundDomainError('Attempt item not found.');

    return { saved: true, itemId: payload.itemId };
  }

  async submitAttempt(attemptId: string, userId: string): Promise<AttemptReviewDto> {
    const { attempt, mod } = await this.loadOwnedAttempt(attemptId, userId);
    if (attempt.status === 'completed') {
      return this.buildReviewDto(attempt, mod);
    }

    const admin = this.supabaseService.getAdminClient();
    const { data: itemsData, error: itemsErr } = await admin
      .from('attempt_items')
      .select('*')
      .eq('attempt_id', attemptId)
      .order('item_order', { ascending: true });

    if (itemsErr) throw new Error(itemsErr.message);
    const items = (itemsData ?? []) as AttemptItemRow[];
    const questionIds = items.map((i) => i.question_id);

    const [questionsRes, optionsRes] = await Promise.all([
      admin.from('questions').select('id, question_type, prompt_markdown').in('id', questionIds),
      admin
        .from('question_options')
        .select('id, question_id, is_correct')
        .in('question_id', questionIds),
    ]);

    const questionMap = new Map<string, { question_type: QuestionType; prompt_markdown: string }>();
    for (const q of (questionsRes.data ?? []) as Array<{
      id: string;
      question_type: QuestionType;
      prompt_markdown: string;
    }>) {
      questionMap.set(q.id, q);
    }

    const correctOptionByQ = new Map<string, string>();
    for (const opt of (optionsRes.data ?? []) as Array<{
      id: string;
      question_id: string;
      is_correct: boolean;
    }>) {
      if (opt.is_correct) {
        correctOptionByQ.set(opt.question_id, opt.id);
      }
    }

    let correctCount = 0;
    let totalScoreAccumulator = 0;

    for (const item of items) {
      const qMeta = questionMap.get(item.question_id);
      if (!qMeta) continue;

      if (qMeta.question_type === 'essay') {
        const evaluation = this.essayEvaluator.evaluate(
          item.essay_response ?? '',
          qMeta.prompt_markdown,
        );
        const passed = evaluation.overallScore >= 60;
        if (passed) correctCount += 1;
        totalScoreAccumulator += evaluation.overallScore;

        await admin
          .from('attempt_items')
          .update({ essay_evaluation: evaluation, is_correct: passed })
          .eq('id', item.id);
      } else {
        const correctId = correctOptionByQ.get(item.question_id);
        const isCorrect = Boolean(item.selected_option_id && item.selected_option_id === correctId);
        if (isCorrect) {
          correctCount += 1;
          totalScoreAccumulator += 100;
        }
        await admin.from('attempt_items').update({ is_correct: isCorrect }).eq('id', item.id);
      }
    }

    const totalQuestions = items.length;
    const scorePercentage =
      totalQuestions > 0 ? Math.round((totalScoreAccumulator / totalQuestions) * 100) / 100 : 0;
    const startedAtMs = new Date(attempt.started_at).getTime();
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
    const completedAt = new Date().toISOString();

    const { data: updatedData, error: updateErr } = await admin
      .from('exam_attempts')
      .update({
        status: 'completed',
        correct_count: correctCount,
        score_percentage: scorePercentage,
        duration_seconds: durationSeconds,
        completed_at: completedAt,
      })
      .eq('id', attempt.id)
      .select('*')
      .single();

    if (updateErr || !updatedData) {
      throw new Error(updateErr?.message ?? 'Failed to submit exam attempt.');
    }

    return this.buildReviewDto(updatedData as AttemptRow, mod);
  }

  async getPdfPayload(attemptId: string, userId: string): Promise<AttemptPdfPayload> {
    const { attempt, mod } = await this.loadOwnedAttempt(attemptId, userId);
    if (attempt.status !== 'completed') {
      throw new DomainError(
        'Solo puedes descargar el PDF de una prueba finalizada.',
        'ATTEMPT_IN_PROGRESS',
        400,
      );
    }

    const admin = this.supabaseService.getAdminClient();
    const { data: profileData } = await admin
      .from('profiles')
      .select('full_name, email')
      .eq('id', userId)
      .maybeSingle();

    const studentName =
      (profileData?.full_name as string | undefined) ||
      (profileData?.email as string | undefined) ||
      'Estudiante';
    const review = await this.buildReviewDto(attempt, mod);
    const datePart = (attempt.completed_at ?? attempt.started_at).slice(0, 10);

    return {
      filename: `saber-pro-${mod.slug}-${datePart}.pdf`,
      review,
      studentName,
    };
  }

  private chunkArray<T>(items: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
      chunks.push(items.slice(i, i + size));
    }
    return chunks;
  }

  private async loadActiveCandidatesWithTitles(moduleId: string): Promise<{
    rows: QuestionRow[];
    titleByStimulusId: Map<string, string>;
  }> {
    const admin = this.supabaseService.getAdminClient();
    const { data: qData, error: qErr } = await admin
      .from('questions')
      .select(
        'id, module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip',
      )
      .eq('is_active', true)
      .eq('module_id', moduleId);

    if (qErr) throw new Error(qErr.message);
    const rows = (qData ?? []) as QuestionRow[];
    const stimulusIds = [
      ...new Set(rows.map((q) => q.stimulus_id).filter((id): id is string => Boolean(id))),
    ];

    const titleByStimulusId = new Map<string, string>();
    for (const chunk of this.chunkArray(stimulusIds, 100)) {
      const { data: stimData } = await admin.from('stimuli').select('id, title').in('id', chunk);
      for (const s of (stimData ?? []) as Array<{ id: string; title: string }>) {
        if (s.title) titleByStimulusId.set(s.id, s.title);
      }
    }

    return { rows, titleByStimulusId };
  }

  private countFreshUnique(
    candidates: RandomizableQuestionCandidate[],
    seenQuestionIds: Set<string>,
    historyContext: GenerationContext,
  ): number {
    const novel = this.randomizer.filterNovelCandidates(
      candidates,
      seenQuestionIds,
      historyContext,
    );
    const chosenStimulusIds = new Set<string>();
    const chosenStimulusTitles: string[] = [];
    const chosenPrompts: string[] = [];
    let count = 0;

    for (const candidate of novel) {
      const stimId = candidate.stimulusId;
      const stimTitle = candidate.stimulusTitle?.trim() ?? '';
      if (
        stimId &&
        stimTitle &&
        !chosenStimulusIds.has(stimId) &&
        isTitleRepeated(stimTitle, chosenStimulusTitles)
      ) {
        continue;
      }
      if (
        candidate.promptMarkdown &&
        isPromptTemplateRepeated(candidate.promptMarkdown, chosenPrompts)
      ) {
        continue;
      }
      count += 1;
      if (candidate.promptMarkdown) chosenPrompts.push(candidate.promptMarkdown);
      if (stimId && !chosenStimulusIds.has(stimId)) {
        chosenStimulusIds.add(stimId);
        if (stimTitle) chosenStimulusTitles.push(stimTitle);
      }
    }

    return count;
  }

  /**
   * Consulta TODO el historial de intentos del usuario en el módulo (hasta 200 intentos)
   * y extrae los IDs vistos, títulos de estímulo y plantillas de enunciado deduplicadas
   * para impedir repeticiones en cualquier nueva prueba.
   */
  private async loadUserModuleHistory(
    userId: string,
    moduleId: string,
  ): Promise<{
    seenQuestionIds: Set<string>;
    generationContext: GenerationContext;
  }> {
    const admin = this.supabaseService.getAdminClient();
    const attemptsRes = await admin
      .from('exam_attempts')
      .select('id')
      .eq('user_id', userId)
      .eq('module_id', moduleId)
      .order('created_at', { ascending: false })
      .limit(200);

    const attemptIds = ((attemptsRes.data ?? []) as Array<{ id: string }>).map((a) => a.id);
    const seenQuestionIds = new Set<string>();

    if (attemptIds.length === 0) {
      return {
        seenQuestionIds,
        generationContext: { previousPrompts: [], previousStimulusTitles: [] },
      };
    }

    const orderedQuestionIds: string[] = [];
    for (const chunk of this.chunkArray(attemptIds, 50)) {
      const { data: itemsData } = await admin
        .from('attempt_items')
        .select('attempt_id, question_id')
        .in('attempt_id', chunk);

      const itemsByAttempt = new Map<string, string[]>();
      for (const item of (itemsData ?? []) as Array<{ attempt_id: string; question_id: string }>) {
        const list = itemsByAttempt.get(item.attempt_id) ?? [];
        list.push(item.question_id);
        itemsByAttempt.set(item.attempt_id, list);
      }

      // Preserva el orden del intento más reciente al más antiguo.
      for (const attemptId of chunk) {
        for (const qId of itemsByAttempt.get(attemptId) ?? []) {
          if (!seenQuestionIds.has(qId)) {
            seenQuestionIds.add(qId);
            orderedQuestionIds.push(qId);
          }
        }
      }
    }

    if (orderedQuestionIds.length === 0) {
      return {
        seenQuestionIds,
        generationContext: { previousPrompts: [], previousStimulusTitles: [] },
      };
    }

    const questionMeta = new Map<string, { prompt_markdown: string; stimulus_id: string | null }>();
    const stimulusIds = new Set<string>();
    for (const chunk of this.chunkArray(orderedQuestionIds, 100)) {
      const { data: qRows } = await admin
        .from('questions')
        .select('id, prompt_markdown, stimulus_id')
        .in('id', chunk);

      for (const q of (qRows ?? []) as Array<{
        id: string;
        prompt_markdown: string;
        stimulus_id: string | null;
      }>) {
        questionMeta.set(q.id, q);
        if (q.stimulus_id) stimulusIds.add(q.stimulus_id);
      }
    }

    const titleByStimulusId = new Map<string, string>();
    for (const chunk of this.chunkArray([...stimulusIds], 100)) {
      const { data: sRows } = await admin.from('stimuli').select('id, title').in('id', chunk);
      for (const s of (sRows ?? []) as Array<{ id: string; title: string }>) {
        if (s.title) titleByStimulusId.set(s.id, s.title);
      }
    }

    const allPrompts: string[] = [];
    const allTitles: string[] = [];
    for (const qId of orderedQuestionIds) {
      const meta = questionMeta.get(qId);
      if (!meta) continue;
      if (meta.prompt_markdown) {
        allPrompts.push(sanitizeDisplayText(meta.prompt_markdown));
      }
      if (meta.stimulus_id) {
        const stimTitle = titleByStimulusId.get(meta.stimulus_id);
        if (stimTitle) {
          allTitles.push(sanitizeDisplayText(stimTitle));
        }
      }
    }

    return {
      seenQuestionIds,
      generationContext: deduplicateHistoryContext(allPrompts, allTitles),
    };
  }

  /** Selecciona las fuentes prioritarias actualizadas según cada uno de los 9 módulos activos. */
  private getPreferredSourcesForModule(moduleSlug: string): PublicSourceName[] {
    if (moduleSlug === 'lectura-critica') {
      const openPair: PublicSourceName[] =
        Math.random() < 0.5 ? ['openalex', 'gutendex'] : ['gutendex', 'openalex'];
      return ['ai_expert', ...openPair];
    }
    if (moduleSlug === 'razonamiento-cuantitativo') {
      const rcOpenSources: PublicSourceName[] = ['openmeteo', 'worldbank', 'datosgov'].sort(
        () => Math.random() - 0.5,
      ) as PublicSourceName[];
      return ['ai_expert', ...rcOpenSources];
    }
    if (moduleSlug === 'ingles') {
      return ['ai_expert', 'datamuse'];
    }
    if (moduleSlug === 'competencias-ciudadanas' || moduleSlug === 'estudio-proyectual') {
      return ['ai_expert', 'wikipedia'];
    }
    return ['ai_expert'];
  }

  /**
   * Lanza la sincronización de fuentes externas en segundo plano (con bloqueo por módulo)
   * pasando el contexto del último intento para evitar preguntas repetidas.
   */
  private scheduleBackgroundReplenish(
    moduleSlug: string,
    sources: PublicSourceName[],
    maxSourcesToSync: number,
    userId: string,
    context: GenerationContext,
  ): void {
    if (this.replenishInFlight.has(moduleSlug)) {
      return;
    }

    this.replenishInFlight.add(moduleSlug);
    void (async () => {
      try {
        let syncedSources = 0;
        for (const source of sources) {
          if (syncedSources >= maxSourcesToSync) break;
          try {
            const result = await this.ingestionRepo.syncPublicSource(
              source,
              moduleSlug,
              source === 'ai_expert' ? 5 : 2,
              userId,
              context,
            );
            if (result.itemsCreated > 0) {
              syncedSources += 1;
            }
          } catch (err) {
            this.logger.warn(
              `Background auto-replenish via ${source} failed for ${moduleSlug}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      } finally {
        this.replenishInFlight.delete(moduleSlug);
      }
    })();
  }

  private async loadOwnedAttempt(
    attemptId: string,
    userId: string,
  ): Promise<{ attempt: AttemptRow; mod: ModuleRow }> {
    const admin = this.supabaseService.getAdminClient();
    const { data: attemptData, error } = await admin
      .from('exam_attempts')
      .select('*')
      .eq('id', attemptId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!attemptData) throw new NotFoundDomainError('Exam attempt not found.');

    const attempt = attemptData as AttemptRow;
    const { data: modData, error: modErr } = await admin
      .from('exam_modules')
      .select('id, slug, name, category, supports_essay, default_question_count, default_duration_minutes')
      .eq('id', attempt.module_id)
      .single();

    if (modErr || !modData) throw new NotFoundDomainError('Exam module not found.');

    return { attempt, mod: modData as ModuleRow };
  }

  private async loadQuestionContext(items: AttemptItemRow[]): Promise<{
    questions: Map<string, QuestionRow>;
    optionsById: Map<string, OptionRow>;
    optionsByQuestion: Map<string, OptionRow[]>;
    stimuli: Map<string, StimulusRow>;
    competencies: Map<string, CompetencyRow>;
  }> {
    const admin = this.supabaseService.getAdminClient();
    const questionIds = items.map((i) => i.question_id);

    const [qRes, oRes] = await Promise.all([
      admin.from('questions').select('*').in('id', questionIds),
      admin.from('question_options').select('*').in('question_id', questionIds),
    ]);

    const questionRows = (qRes.data ?? []) as QuestionRow[];
    const optionRows = (oRes.data ?? []) as OptionRow[];

    const stimulusIds = [
      ...new Set(questionRows.map((q) => q.stimulus_id).filter((id): id is string => Boolean(id))),
    ];
    const competencyIds = [...new Set(questionRows.map((q) => q.competency_id))];

    const [sRes, cRes] = await Promise.all([
      stimulusIds.length > 0
        ? admin.from('stimuli').select('*').in('id', stimulusIds)
        : Promise.resolve({ data: [] }),
      competencyIds.length > 0
        ? admin.from('competencies').select('id, name, affirmation').in('id', competencyIds)
        : Promise.resolve({ data: [] }),
    ]);

    const questions = new Map(questionRows.map((q) => [q.id, q]));
    const optionsById = new Map(optionRows.map((o) => [o.id, o]));
    const optionsByQuestion = new Map<string, OptionRow[]>();
    for (const o of optionRows) {
      const list = optionsByQuestion.get(o.question_id) ?? [];
      list.push(o);
      optionsByQuestion.set(o.question_id, list);
    }
    const stimuli = new Map(((sRes.data ?? []) as StimulusRow[]).map((s) => [s.id, s]));
    const competencies = new Map(((cRes.data ?? []) as CompetencyRow[]).map((c) => [c.id, c]));

    return { questions, optionsById, optionsByQuestion, stimuli, competencies };
  }

  private mapStimulus(row: StimulusRow | undefined): AttemptStimulusDto | null {
    if (!row) return null;
    return {
      id: row.id,
      title: sanitizeDisplayText(row.title),
      contentType: row.content_type,
      bodyMarkdown: row.body_markdown,
      sourceCitation: row.source_citation,
      sourceUrl: row.source_url,
      license: row.license,
    };
  }

  private async buildSessionDto(attempt: AttemptRow, mod: ModuleRow): Promise<AttemptSessionDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: itemsData, error } = await admin
      .from('attempt_items')
      .select('*')
      .eq('attempt_id', attempt.id)
      .order('item_order', { ascending: true });

    if (error) throw new Error(error.message);
    const items = (itemsData ?? []) as AttemptItemRow[];
    const ctx = await this.loadQuestionContext(items);

    const questions: AttemptQuestionDto[] = items.map((item) => {
      const q = ctx.questions.get(item.question_id)!;
      const comp = ctx.competencies.get(q.competency_id);
      const rawOptions = ctx.optionsByQuestion.get(q.id) ?? [];
      const orderedIds =
        Array.isArray(item.option_order) && item.option_order.length > 0
          ? item.option_order
          : rawOptions.map((o) => o.id);

      const options = orderedIds
        .map((id) => ctx.optionsById.get(id))
        .filter((o): o is OptionRow => Boolean(o))
        .map((o, idx) => ({
          id: o.id,
          label: OPTION_LABELS[idx] ?? o.label,
          contentMarkdown: sanitizeDisplayText(o.content_markdown),
        }));

      return {
        itemId: item.id,
        questionId: q.id,
        itemOrder: item.item_order,
        questionType: q.question_type,
        difficulty: q.difficulty,
        competencyName: comp?.name ?? 'General',
        promptMarkdown: sanitizeDisplayText(q.prompt_markdown),
        stimulus: q.stimulus_id ? this.mapStimulus(ctx.stimuli.get(q.stimulus_id)) : null,
        options,
        selectedOptionId: item.selected_option_id,
        essayResponse: item.essay_response,
        timeSpentSeconds: item.time_spent_seconds,
      };
    });

    return {
      id: attempt.id,
      moduleId: mod.id,
      moduleSlug: mod.slug,
      moduleName: mod.name,
      moduleCategory: mod.category,
      supportsEssay: mod.supports_essay,
      parentAttemptId: attempt.parent_attempt_id,
      mode: attempt.mode,
      status: attempt.status,
      totalQuestions: attempt.total_questions,
      durationSeconds: attempt.duration_seconds,
      timeLimitSeconds: attempt.time_limit_seconds,
      startedAt: attempt.started_at,
      questions,
    };
  }

  private async buildReviewDto(attempt: AttemptRow, mod: ModuleRow): Promise<AttemptReviewDto> {
    const admin = this.supabaseService.getAdminClient();
    const [{ data: itemsData }, resourcesRes, parentRes] = await Promise.all([
      admin
        .from('attempt_items')
        .select('*')
        .eq('attempt_id', attempt.id)
        .order('item_order', { ascending: true }),
      admin.from('study_resources').select('*').eq('module_id', mod.id),
      attempt.parent_attempt_id
        ? admin
            .from('exam_attempts')
            .select('id, score_percentage')
            .eq('id', attempt.parent_attempt_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const items = (itemsData ?? []) as AttemptItemRow[];
    const ctx = await this.loadQuestionContext(items);

    const compBuckets = new Map<string, { total: number; correct: number }>();

    const questions: ReviewedQuestionDto[] = items.map((item) => {
      const q = ctx.questions.get(item.question_id)!;
      const comp = ctx.competencies.get(q.competency_id);
      const compName = comp?.name ?? 'General';
      const rawOptions = ctx.optionsByQuestion.get(q.id) ?? [];
      const orderedIds =
        Array.isArray(item.option_order) && item.option_order.length > 0
          ? item.option_order
          : rawOptions.map((o) => o.id);

      let correctOptionId: string | null = null;
      const options: ReviewedOptionDto[] = orderedIds
        .map((id) => ctx.optionsById.get(id))
        .filter((o): o is OptionRow => Boolean(o))
        .map((o, idx) => {
          if (o.is_correct) correctOptionId = o.id;
          return {
            id: o.id,
            label: OPTION_LABELS[idx] ?? o.label,
            contentMarkdown: sanitizeDisplayText(o.content_markdown),
            isCorrect: o.is_correct,
            explanation: sanitizeDisplayText(o.explanation),
          };
        });

      const bucket = compBuckets.get(compName) ?? { total: 0, correct: 0 };
      bucket.total += 1;
      if (item.is_correct) bucket.correct += 1;
      compBuckets.set(compName, bucket);

      return {
        itemId: item.id,
        questionId: q.id,
        itemOrder: item.item_order,
        questionType: q.question_type,
        difficulty: q.difficulty,
        competencyName: compName,
        affirmation: comp?.affirmation ?? '',
        promptMarkdown: sanitizeDisplayText(q.prompt_markdown),
        generalExplanation: sanitizeDisplayText(q.general_explanation),
        studyTip: q.study_tip ? sanitizeDisplayText(q.study_tip) : q.study_tip,
        stimulus: q.stimulus_id ? this.mapStimulus(ctx.stimuli.get(q.stimulus_id)) : null,
        options,
        selectedOptionId: item.selected_option_id,
        correctOptionId,
        essayResponse: item.essay_response,
        essayEvaluation: item.essay_evaluation,
        isCorrect: item.is_correct,
        timeSpentSeconds: item.time_spent_seconds,
      };
    });

    const competencyBreakdown: CompetencyBreakdownDto[] = [...compBuckets.entries()].map(
      ([competencyName, counts]) => ({
        competencyName,
        total: counts.total,
        correct: counts.correct,
        percentage: counts.total > 0 ? Math.round((counts.correct / counts.total) * 100) : 0,
      }),
    );

    const studyResources: StudyResourceDto[] = ((resourcesRes.data ?? []) as ResourceRow[]).map(
      (r) => ({
        id: r.id,
        moduleId: r.module_id,
        competencyId: r.competency_id,
        title: r.title,
        resourceType: r.resource_type,
        url: r.url,
        authorOrSource: r.author_or_source,
        license: r.license,
        summary: r.summary,
        isOfficial: r.is_official,
      }),
    );

    const currentScore = Number(attempt.score_percentage);
    let comparison: AttemptComparisonDto | null = null;
    if (parentRes.data) {
      const parentScore = Number(parentRes.data.score_percentage);
      comparison = {
        parentAttemptId: parentRes.data.id as string,
        parentScore,
        currentScore,
        delta: Math.round((currentScore - parentScore) * 100) / 100,
      };
    }

    return {
      id: attempt.id,
      moduleId: mod.id,
      moduleSlug: mod.slug,
      moduleName: mod.name,
      moduleCategory: mod.category,
      supportsEssay: mod.supports_essay,
      parentAttemptId: attempt.parent_attempt_id,
      mode: attempt.mode,
      status: attempt.status,
      totalQuestions: attempt.total_questions,
      correctCount: attempt.correct_count,
      scorePercentage: currentScore,
      durationSeconds: attempt.duration_seconds,
      timeLimitSeconds: attempt.time_limit_seconds,
      startedAt: attempt.started_at,
      completedAt: attempt.completed_at,
      competencyBreakdown,
      comparison,
      questions,
      studyResources,
    };
  }
}
