import { Injectable } from '@nestjs/common';
import type {
  CompetencyDto,
  ExamModuleDetailDto,
  ExamModuleSummaryDto,
  ModuleCategory,
  ResourceType,
  StudyResourceDto,
} from '@app/shared';
import { NotFoundDomainError } from '../../../../shared/domain/errors/domain.error.js';
import { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import type { ExamModulesRepository } from '../../domain/repositories/exam-modules.repository.js';

interface ModuleRow {
  id: string;
  slug: string;
  name: string;
  category: ModuleCategory;
  description: string;
  icon: string;
  default_question_count: number;
  default_duration_minutes: number;
  supports_essay: boolean;
  is_active: boolean;
  sort_order: number;
}

interface AttemptStatRow {
  id: string;
  module_id: string;
  status: string;
  score_percentage: number;
  time_limit_seconds: number;
  started_at: string;
  completed_at: string | null;
}

const PARAMETRIC_SLUGS = new Set([
  'razonamiento-cuantitativo',
  'formulacion-proyectos',
  'formulacion-proyectos-ingenieria',
]);

interface CompetencyRow {
  id: string;
  module_id: string;
  name: string;
  affirmation: string;
  evidence: string;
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

@Injectable()
export class SupabaseExamModulesAdapter implements ExamModulesRepository {
  constructor(private readonly supabaseService: SupabaseService) {}

  private mapModule(
    row: ModuleRow,
    stats: { attemptsCount: number; lastScore: number | null; bestScore: number | null },
    availableQuestionCount: number,
    activeAttemptId: string | null,
  ): ExamModuleSummaryDto {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      description: row.description,
      icon: row.icon,
      defaultQuestionCount: row.default_question_count,
      defaultDurationMinutes: row.default_duration_minutes,
      availableQuestionCount,
      activeAttemptId,
      supportsEssay: row.supports_essay,
      isActive: row.is_active,
      sortOrder: row.sort_order,
      userStats: stats,
    };
  }

  private computeAvailableCount(row: ModuleRow, bankCount: number): number {
    if (row.supports_essay) {
      return 1;
    }
    const bonus = PARAMETRIC_SLUGS.has(row.slug) ? 2 : 0;
    return Math.min(row.default_question_count, Math.max(bankCount + bonus, 0));
  }

  private computeActiveAttempts(attempts: AttemptStatRow[]): Map<string, string> {
    const map = new Map<string, string>();
    const now = Date.now();
    for (const attempt of attempts) {
      if (attempt.status !== 'in_progress') continue;
      if (map.has(attempt.module_id)) continue;
      const elapsedMs = now - new Date(attempt.started_at).getTime();
      if (elapsedMs < attempt.time_limit_seconds * 1000) {
        map.set(attempt.module_id, attempt.id);
      }
    }
    return map;
  }

  private computeStats(
    attempts: AttemptStatRow[],
  ): Map<string, { attemptsCount: number; lastScore: number | null; bestScore: number | null }> {
    const map = new Map<
      string,
      { attemptsCount: number; lastScore: number | null; bestScore: number | null }
    >();

    for (const attempt of attempts) {
      if (attempt.status !== 'completed') continue;
      const score = Number(attempt.score_percentage);
      const current = map.get(attempt.module_id) ?? {
        attemptsCount: 0,
        lastScore: null,
        bestScore: null,
      };
      current.attemptsCount += 1;
      if (current.lastScore === null) {
        current.lastScore = score;
      }
      if (current.bestScore === null || score > current.bestScore) {
        current.bestScore = score;
      }
      map.set(attempt.module_id, current);
    }

    return map;
  }

  async listForUser(userId?: string): Promise<ExamModuleSummaryDto[]> {
    const admin = this.supabaseService.getAdminClient();
    const [modulesRes, questionsRes, attemptsRes] = await Promise.all([
      admin
        .from('exam_modules')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      admin.from('questions').select('module_id').eq('is_active', true),
      userId
        ? admin
            .from('exam_attempts')
            .select('id, module_id, status, score_percentage, time_limit_seconds, started_at, completed_at')
            .eq('user_id', userId)
            .order('started_at', { ascending: false })
        : Promise.resolve({ data: [] as AttemptStatRow[] }),
    ]);

    if (modulesRes.error) {
      throw new Error(modulesRes.error.message);
    }

    const qCountByModule = new Map<string, number>();
    for (const q of (questionsRes.data ?? []) as Array<{ module_id: string }>) {
      qCountByModule.set(q.module_id, (qCountByModule.get(q.module_id) ?? 0) + 1);
    }

    const attempts = (attemptsRes.data ?? []) as AttemptStatRow[];
    const statsByModule = this.computeStats(attempts);
    const activeByModule = this.computeActiveAttempts(attempts);
    const emptyStats = { attemptsCount: 0, lastScore: null, bestScore: null };

    return ((modulesRes.data ?? []) as ModuleRow[]).map((row) =>
      this.mapModule(
        row,
        statsByModule.get(row.id) ?? emptyStats,
        this.computeAvailableCount(row, qCountByModule.get(row.id) ?? 0),
        activeByModule.get(row.id) ?? null,
      ),
    );
  }

  async getDetailBySlug(slug: string, userId: string): Promise<ExamModuleDetailDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: moduleData, error } = await admin
      .from('exam_modules')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    if (!moduleData) {
      throw new NotFoundDomainError(`Module "${slug}" not found.`);
    }

    const mod = moduleData as ModuleRow;
    const [compRes, resRes, questionsRes, attemptsRes] = await Promise.all([
      admin.from('competencies').select('*').eq('module_id', mod.id),
      admin.from('study_resources').select('*').eq('module_id', mod.id),
      admin.from('questions').select('id').eq('module_id', mod.id).eq('is_active', true),
      admin
        .from('exam_attempts')
        .select('id, module_id, status, score_percentage, time_limit_seconds, started_at, completed_at')
        .eq('user_id', userId)
        .eq('module_id', mod.id)
        .order('started_at', { ascending: false }),
    ]);

    const attempts = (attemptsRes.data ?? []) as AttemptStatRow[];
    const stats = this.computeStats(attempts).get(mod.id) ?? {
      attemptsCount: 0,
      lastScore: null,
      bestScore: null,
    };
    const activeAttemptId = this.computeActiveAttempts(attempts).get(mod.id) ?? null;
    const bankCount = (questionsRes.data ?? []).length;

    const competencies: CompetencyDto[] = ((compRes.data ?? []) as CompetencyRow[]).map((c) => ({
      id: c.id,
      moduleId: c.module_id,
      name: c.name,
      affirmation: c.affirmation,
      evidence: c.evidence,
    }));

    const studyResources: StudyResourceDto[] = ((resRes.data ?? []) as ResourceRow[]).map((r) => ({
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
    }));

    return {
      ...this.mapModule(mod, stats, this.computeAvailableCount(mod, bankCount), activeAttemptId),
      competencies,
      studyResources,
    };
  }
}
