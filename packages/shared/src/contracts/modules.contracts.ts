export type ModuleCategory = 'generic' | 'specific' | 'integral';

export type ResourceType = 'reading' | 'video' | 'audio' | 'forum';

export interface StudyResourceDto {
  id: string;
  moduleId: string;
  competencyId: string | null;
  title: string;
  resourceType: ResourceType;
  url: string;
  authorOrSource: string;
  license: string;
  summary: string;
  isOfficial: boolean;
}

export interface CompetencyDto {
  id: string;
  moduleId: string;
  name: string;
  affirmation: string;
  evidence: string;
}

export interface ModuleUserStatsDto {
  attemptsCount: number;
  lastScore: number | null;
  bestScore: number | null;
}

export interface ExamModuleSummaryDto {
  id: string;
  slug: string;
  name: string;
  category: ModuleCategory;
  description: string;
  icon: string;
  defaultQuestionCount: number;
  defaultDurationMinutes: number;
  availableQuestionCount: number;
  activeAttemptId: string | null;
  supportsEssay: boolean;
  isActive: boolean;
  sortOrder: number;
  userStats: ModuleUserStatsDto;
}

export interface ExamModuleDetailDto extends ExamModuleSummaryDto {
  competencies: CompetencyDto[];
  studyResources: StudyResourceDto[];
}
