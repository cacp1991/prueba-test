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
  module_id: string;
  score_percentage: number;
  completed_at: string | null;
}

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
      supportsEssay: row.supports_essay,
      isActive: row.is_active,
      sortOrder: row.sort_order,
      userStats: stats,
    };
  }

  private computeStats(
    attempts: AttemptStatRow[],
  ): Map<string, { attemptsCount: number; lastScore: number | null; bestScore: number | null }> {
    const map = new Map<
      string,
      { attemptsCount: number; lastScore: number | null; bestScore: number | null }
    >();

    for (const attempt of attempts) {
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

  async listForUser(userId: string): Promise<ExamModuleSummaryDto[]> {
    const admin = this.supabaseService.getAdminClient();
    const [modulesRes, attemptsRes] = await Promise.all([
      admin
        .from('exam_modules')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      admin
        .from('exam_attempts')
        .select('module_id, score_percentage, completed_at')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false }),
    ]);

    if (modulesRes.error) {
      throw new Error(modulesRes.error.message);
    }

    const statsByModule = this.computeStats((attemptsRes.data ?? []) as AttemptStatRow[]);
    const emptyStats = { attemptsCount: 0, lastScore: null, bestScore: null };

    return ((modulesRes.data ?? []) as ModuleRow[]).map((row) =>
      this.mapModule(row, statsByModule.get(row.id) ?? emptyStats),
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
    const [compRes, resRes, attemptsRes] = await Promise.all([
      admin.from('competencies').select('*').eq('module_id', mod.id),
      admin.from('study_resources').select('*').eq('module_id', mod.id),
      admin
        .from('exam_attempts')
        .select('module_id, score_percentage, completed_at')
        .eq('user_id', userId)
        .eq('module_id', mod.id)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false }),
    ]);

    const stats = this.computeStats((attemptsRes.data ?? []) as AttemptStatRow[]).get(mod.id) ?? {
      attemptsCount: 0,
      lastScore: null,
      bestScore: null,
    };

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
      ...this.mapModule(mod, stats),
      competencies,
      studyResources,
    };
  }
}
