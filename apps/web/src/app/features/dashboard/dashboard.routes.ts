import type { Routes } from '@angular/router';
import { EXAM_MODULES_REPOSITORY } from './application/tokens/dashboard.tokens';
import { GetExamModulesUseCase } from './application/use-cases/get-exam-modules.use-case';
import { GetRecentHistoryUseCase } from './application/use-cases/get-recent-history.use-case';
import { HttpExamModulesAdapter } from './infrastructure/adapters/http-exam-modules.adapter';
import { DashboardPage } from './presentation/pages/dashboard.page';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    component: DashboardPage,
    providers: [
      GetExamModulesUseCase,
      GetRecentHistoryUseCase,
      {
        provide: EXAM_MODULES_REPOSITORY,
        useClass: HttpExamModulesAdapter,
      },
    ],
  },
];
