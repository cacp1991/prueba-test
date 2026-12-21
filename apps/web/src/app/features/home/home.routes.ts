import type { Routes } from '@angular/router';
import { SYSTEM_STATUS_REPOSITORY } from './application/tokens/system-status.tokens';
import { GetSystemStatusUseCase } from './application/use-cases/get-system-status.use-case';
import { HttpSystemStatusAdapter } from './infrastructure/adapters/http-system-status.adapter';
import { HomePage } from './presentation/pages/home.page';

export const HOME_ROUTES: Routes = [
  {
    path: '',
    component: HomePage,
    providers: [
      GetSystemStatusUseCase,
      {
        provide: SYSTEM_STATUS_REPOSITORY,
        useClass: HttpSystemStatusAdapter,
      },
    ],
  },
];
