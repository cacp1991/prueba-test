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
  StimulusMediaMetadataDto,
  StudyResourceDto,
} from '@app/shared';
import {
  AI_QUESTION_GENERATOR_PORT,
  type AiQuestionGeneratorPort,
} from '../../../../integrations/ai-generator/ai-generator.port.js';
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
import { ExamRandomizerService } from '../../domain/services/exam-randomizer.service.js';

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
  media_metadata?: Record<string, unknown> | null;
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

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

interface ModuleReplenishPolicy {
  sources: PublicSourceName[];
  maxSyncs: number;
  requiresAi: boolean;
  supportsParametricFallback: boolean;
  minBankEnv?: string;
  minUnseenEnv?: string;
  autoGenerateEnv?: string;
  defaultMinBank?: number;
  defaultMinUnseen?: number;
}

const MODULE_REPLENISH_POLICIES: Record<string, ModuleReplenishPolicy> = {
  'lectura-critica': {
    sources: ['gutendex', 'openalex'],
    maxSyncs: 1,
    requiresAi: true,
    supportsParametricFallback: false,
    autoGenerateEnv: 'LECTURA_CRITICA_AUTO_GENERATE',
    minBankEnv: 'LECTURA_CRITICA_MIN_BANK_SIZE',
    minUnseenEnv: 'LECTURA_CRITICA_MIN_UNSEEN',
  },
  'razonamiento-cuantitativo': {
    sources: ['openmeteo', 'worldbank', 'datosgov'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: true,
    autoGenerateEnv: 'RAZONAMIENTO_CUANTITATIVO_AUTO_GENERATE',
    minBankEnv: 'RAZONAMIENTO_CUANTITATIVO_MIN_BANK_SIZE',
    minUnseenEnv: 'RAZONAMIENTO_CUANTITATIVO_MIN_UNSEEN',
  },
  'competencias-ciudadanas': {
    sources: ['constitution', 'wikipedia'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: false,
  },
  'formulacion-proyectos-ingenieria': {
    sources: ['openalex', 'parametric'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: true,
  },
  'estudio-proyectual': {
    sources: ['wikimedia', 'wikipedia'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: false,
  },
  ingles: {
    sources: ['wikipedia_en', 'gutendex', 'datamuse'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: false,
  },
  'comunicacion-escrita': {
    sources: ['debate'],
    maxSyncs: 1,
    requiresAi: false,
    supportsParametricFallback: false,
    defaultMinBank: 10,
    defaultMinUnseen: 2,
  },
  'diseno-de-software': {
    sources: ['software_standards', 'openalex'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: false,
  },
  'formulacion-proyectos': {
    sources: ['worldbank', 'datosgov', 'parametric'],
    maxSyncs: 2,
    requiresAi: false,
    supportsParametricFallback: true,
  },
};

@Injectable()
export class SupabaseAttemptsAdapter implements AttemptsRepository {
  private readonly randomizer = new ExamRandomizerService();
  private readonly logger = new Logger(SupabaseAttemptsAdapter.name);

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

    // Generate fresh zero-token parametric items (6 varied engineering items for RC, 2 for other modules)
    if (this.parametricGenerator.supports(mod.slug)) {
      const freshCount = mod.slug === 'razonamiento-cuantitativo' ? 6 : 2;
      const freshBatch = this.parametricGenerator.generateBatchForModule(mod.slug, freshCount);
      await this.ingestionRepo.importPayload(
        {
          moduleSlug: mod.slug,
          stimuli: freshBatch.stimuli,
          questions: freshBatch.questions,
        },
        'parametric',
        userId,
      );
    }

    // Fetch candidate questions (integral module draws from all non-essay active modules)
    const questionsQuery = admin
      .from('questions')
      .select('id, module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip')
      .eq('is_active', true)
      .eq('module_id', mod.id);

    const { data: qData, error: qErr } = await questionsQuery;
    if (qErr) throw new Error(qErr.message);

    let candidateRows = (qData ?? []) as QuestionRow[];
    const policy = MODULE_REPLENISH_POLICIES[mod.slug];
    if (candidateRows.length === 0 && !policy) {
      throw new DomainError(
        `No hay preguntas activas disponibles para el módulo "${mod.name}".`,
        'EMPTY_QUESTION_BANK',
        400,
      );
    }

    const recentAttemptsRes = await admin
      .from('exam_attempts')
      .select('id')
      .eq('user_id', userId)
      .eq('module_id', mod.id)
      .order('created_at', { ascending: false })
      .limit(10);

    const recentlySeenIds = new Set<string>();
    const recentAttemptIds = ((recentAttemptsRes.data ?? []) as Array<{ id: string }>).map(
      (a) => a.id,
    );
    if (recentAttemptIds.length > 0) {
      const { data: recentItems } = await admin
        .from('attempt_items')
        .select('question_id')
        .in('attempt_id', recentAttemptIds);
      for (const item of (recentItems ?? []) as Array<{ question_id: string }>) {
        recentlySeenIds.add(item.question_id);
      }
    }

    // Auto-replenish any active Saber Pro module using its Layer 1 + Layer 2 policy.
    const defaultAutoGenerate = this.configService.get<boolean>('AUTO_GENERATE_DEFAULT') ?? true;
    const defaultMinBank = this.configService.get<number>('MODULE_MIN_BANK_SIZE') ?? 20;
    const defaultMinUnseen = this.configService.get<number>('MODULE_MIN_UNSEEN') ?? 10;

    const moduleAutoGenerate = policy?.autoGenerateEnv
      ? (this.configService.get<boolean>(policy.autoGenerateEnv) ?? defaultAutoGenerate)
      : defaultAutoGenerate;
    const moduleMinBank = policy?.minBankEnv
      ? (this.configService.get<number>(policy.minBankEnv) ?? policy.defaultMinBank ?? defaultMinBank)
      : (policy?.defaultMinBank ?? defaultMinBank);
    const moduleMinUnseen = policy?.minUnseenEnv
      ? (this.configService.get<number>(policy.minUnseenEnv) ??
        policy.defaultMinUnseen ??
        defaultMinUnseen)
      : (policy?.defaultMinUnseen ?? defaultMinUnseen);

    let unseenCount = candidateRows.filter((q) => !recentlySeenIds.has(q.id)).length;
    const targetNeeded = Math.max(requestedCount ?? mod.default_question_count, moduleMinUnseen);

    if (
      policy &&
      moduleAutoGenerate &&
      (!policy.requiresAi || this.aiGenerator.isConfigured()) &&
      (candidateRows.length < moduleMinBank || unseenCount < targetNeeded)
    ) {
      const sources = [...policy.sources].sort(() => Math.random() - 0.5);
      let syncedSources = 0;

      for (const source of sources) {
        if (syncedSources >= policy.maxSyncs) break;
        try {
          const result = await this.ingestionRepo.syncPublicSource(source, mod.slug, 1, userId);
          if (result.itemsCreated > 0) {
            syncedSources += 1;
            const { data: refreshed } = await admin
              .from('questions')
              .select('id, module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip')
              .eq('is_active', true)
              .eq('module_id', mod.id);
            candidateRows = (refreshed ?? []) as QuestionRow[];
            unseenCount = candidateRows.filter((q) => !recentlySeenIds.has(q.id)).length;
          }
        } catch (err) {
          this.logger.warn(
            `Auto-replenish via ${source} failed for ${mod.slug}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      if (policy.supportsParametricFallback) {
        const bankDeficit = Math.max(0, moduleMinBank - candidateRows.length);
        const unseenDeficit = Math.max(0, targetNeeded - unseenCount);
        const toGenerate = Math.min(Math.max(bankDeficit, unseenDeficit), 10);

        if (toGenerate > 0) {
          const fallbackBatch = this.parametricGenerator.generateBatchForModule(
            mod.slug,
            toGenerate,
          );
          await this.ingestionRepo.importPayload(
            {
              moduleSlug: mod.slug,
              stimuli: fallbackBatch.stimuli,
              questions: fallbackBatch.questions,
            },
            'parametric',
            userId,
          );
          const { data: refreshed } = await admin
            .from('questions')
            .select('id, module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip')
            .eq('is_active', true)
            .eq('module_id', mod.id);
          candidateRows = (refreshed ?? []) as QuestionRow[];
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

    const defaultModuleCount = !mod.supports_essay
      ? Math.max(mod.default_question_count, moduleMinBank)
      : mod.default_question_count;

    const targetCount = Math.min(
      requestedCount ?? defaultModuleCount,
      candidateRows.length,
    );

    const selected = this.randomizer.selectForAttempt(
      candidateRows.map((q) => ({
        id: q.id,
        stimulusId: q.stimulus_id,
        optionIds: optionIdsByQ.get(q.id) ?? [],
      })),
      targetCount,
      recentlySeenIds,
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
        const evaluation = await this.essayEvaluator.evaluate(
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
    const rawMeta = row.media_metadata;
    let mediaMetadata: StimulusMediaMetadataDto | null = null;
    if (rawMeta && typeof rawMeta === 'object') {
      const imageUrl =
        typeof rawMeta['imageUrl'] === 'string' && rawMeta['imageUrl'].startsWith('https://')
          ? rawMeta['imageUrl']
          : undefined;
      const imageAlt = typeof rawMeta['imageAlt'] === 'string' ? rawMeta['imageAlt'] : undefined;
      const imageCaption =
        typeof rawMeta['imageCaption'] === 'string' ? rawMeta['imageCaption'] : undefined;
      if (imageUrl || imageAlt || imageCaption) {
        mediaMetadata = { imageUrl, imageAlt, imageCaption };
      }
    }
    return {
      id: row.id,
      title: sanitizeDisplayText(row.title),
      contentType: row.content_type,
      bodyMarkdown: row.body_markdown,
      mediaMetadata,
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
