import { Inject, Injectable } from '@nestjs/common';
import type {
  AttemptHistoryItemDto,
  AttemptMode,
  AttemptSessionDto,
  AttemptStatus,
  HistoryOverviewDto,
  PaginatedHistoryDto,
} from '@app/shared';
import {
  DomainError,
  NotFoundDomainError,
} from '../../../../shared/domain/errors/domain.error.js';
import { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import {
  ATTEMPTS_REPOSITORY,
  type AttemptsRepository,
} from '../../../attempts/domain/repositories/attempt.repository.js';
import { ExamRandomizerService } from '../../../attempts/domain/services/exam-randomizer.service.js';
import type {
  HistoryFilterParams,
  HistoryRepository,
} from '../../domain/repositories/history.repository.js';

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

interface ModuleLookupRow {
  id: string;
  slug: string;
  name: string;
}

@Injectable()
export class SupabaseHistoryAdapter implements HistoryRepository {
  private readonly randomizer = new ExamRandomizerService();

  constructor(
    private readonly supabaseService: SupabaseService,
    @Inject(ATTEMPTS_REPOSITORY) private readonly attemptsRepo: AttemptsRepository,
  ) {}

  async listHistory(userId: string, filters: HistoryFilterParams): Promise<PaginatedHistoryDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: modulesData } = await admin
      .from('exam_modules')
      .select('id, slug, name');
    const modules = (modulesData ?? []) as ModuleLookupRow[];
    const moduleById = new Map(modules.map((m) => [m.id, m]));
    const moduleBySlug = new Map(modules.map((m) => [m.slug, m]));

    // Overview KPIs across all user attempts
    const { data: allAttemptsData } = await admin
      .from('exam_attempts')
      .select('module_id, status, score_percentage')
      .eq('user_id', userId);
    const allAttempts = (allAttemptsData ?? []) as Array<{
      module_id: string;
      status: AttemptStatus;
      score_percentage: number;
    }>;
    const completed = allAttempts.filter((a) => a.status === 'completed');
    const averageScore =
      completed.length > 0
        ? Math.round(
            (completed.reduce((acc, a) => acc + Number(a.score_percentage), 0) / completed.length) *
              10,
          ) / 10
        : null;

    let bestModuleName: string | null = null;
    let bestModuleScore: number | null = null;
    for (const a of completed) {
      const score = Number(a.score_percentage);
      if (bestModuleScore === null || score > bestModuleScore) {
        bestModuleScore = score;
        bestModuleName = moduleById.get(a.module_id)?.name ?? null;
      }
    }

    const overview: HistoryOverviewDto = {
      totalAttempts: allAttempts.length,
      completedAttempts: completed.length,
      averageScore,
      bestModuleName,
      bestModuleScore,
    };

    // Filtered paginated query
    let query = admin
      .from('exam_attempts')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('started_at', { ascending: false });

    if (filters.moduleSlug) {
      const targetMod = moduleBySlug.get(filters.moduleSlug);
      if (!targetMod) {
        return { items: [], total: 0, page: filters.page, pageSize: filters.pageSize, overview };
      }
      query = query.eq('module_id', targetMod.id);
    }

    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.minScore !== undefined) {
      query = query.gte('score_percentage', filters.minScore);
    }
    if (filters.maxScore !== undefined) {
      query = query.lte('score_percentage', filters.maxScore);
    }

    const from = (filters.page - 1) * filters.pageSize;
    const to = from + filters.pageSize - 1;

    const { data, error, count } = await query.range(from, to);
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as AttemptRow[];
    const items: AttemptHistoryItemDto[] = rows.map((row) => {
      const mod = moduleById.get(row.module_id);
      return {
        id: row.id,
        moduleId: row.module_id,
        moduleSlug: mod?.slug ?? 'unknown',
        moduleName: mod?.name ?? 'Módulo',
        parentAttemptId: row.parent_attempt_id,
        mode: row.mode,
        status: row.status,
        totalQuestions: row.total_questions,
        correctCount: row.correct_count,
        scorePercentage: Number(row.score_percentage),
        durationSeconds: row.duration_seconds,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        hasIncorrectItems: row.status === 'completed' && row.correct_count < row.total_questions,
      };
    });

    return {
      items,
      total: count ?? items.length,
      page: filters.page,
      pageSize: filters.pageSize,
      overview,
    };
  }

  async retryAttempt(
    userId: string,
    attemptId: string,
    mode: 'retry_full' | 'retry_incorrect',
  ): Promise<AttemptSessionDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: originalData, error } = await admin
      .from('exam_attempts')
      .select('*')
      .eq('id', attemptId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!originalData) throw new NotFoundDomainError('Original attempt not found.');

    const original = originalData as AttemptRow;
    if (mode === 'retry_incorrect' && original.status !== 'completed') {
      throw new DomainError(
        'Solo puedes repetir las preguntas falladas de una prueba que ya haya finalizado.',
        'ATTEMPT_NOT_COMPLETED',
        400,
      );
    }

    if (original.status === 'in_progress' && mode === 'retry_full') {
      await admin
        .from('exam_attempts')
        .update({ status: 'expired' })
        .eq('id', original.id)
        .eq('user_id', userId);
    }

    let itemsQuery = admin
      .from('attempt_items')
      .select('question_id, is_correct')
      .eq('attempt_id', original.id);

    if (mode === 'retry_incorrect') {
      itemsQuery = itemsQuery.eq('is_correct', false);
    }

    const { data: originalItemsData, error: itemsErr } = await itemsQuery;
    if (itemsErr) throw new Error(itemsErr.message);

    const questionIds = ((originalItemsData ?? []) as Array<{ question_id: string }>).map(
      (i) => i.question_id,
    );

    if (questionIds.length === 0) {
      throw new DomainError(
        'No tienes preguntas incorrectas en este intento para repetir.',
        'NO_INCORRECT_ITEMS',
        400,
      );
    }

    const { data: optionsData } = await admin
      .from('question_options')
      .select('id, question_id')
      .in('question_id', questionIds);

    const optionIdsByQ = new Map<string, string[]>();
    for (const opt of (optionsData ?? []) as Array<{ id: string; question_id: string }>) {
      const list = optionIdsByQ.get(opt.question_id) ?? [];
      list.push(opt.id);
      optionIdsByQ.set(opt.question_id, list);
    }

    const shuffledItems = this.randomizer.shuffleForRetry(
      questionIds.map((qId) => ({
        id: qId,
        stimulusId: null,
        optionIds: optionIdsByQ.get(qId) ?? [],
      })),
    );

    const proportionalLimit = Math.max(
      300,
      Math.round((original.time_limit_seconds / Math.max(1, original.total_questions)) * shuffledItems.length),
    );

    const { data: newAttemptData, error: newAttemptErr } = await admin
      .from('exam_attempts')
      .insert({
        user_id: userId,
        module_id: original.module_id,
        parent_attempt_id: original.id,
        mode,
        status: 'in_progress',
        total_questions: shuffledItems.length,
        time_limit_seconds: proportionalLimit,
      })
      .select('id')
      .single();

    if (newAttemptErr || !newAttemptData) {
      throw new Error(newAttemptErr?.message ?? 'Failed to create retry attempt.');
    }

    const newAttemptId = newAttemptData.id as string;
    const { error: insertItemsErr } = await admin.from('attempt_items').insert(
      shuffledItems.map((item, idx) => ({
        attempt_id: newAttemptId,
        question_id: item.questionId,
        item_order: idx + 1,
        option_order: item.optionOrder,
      })),
    );

    if (insertItemsErr) throw new Error(insertItemsErr.message);

    return (await this.attemptsRepo.getAttempt(newAttemptId, userId)) as AttemptSessionDto;
  }
}
