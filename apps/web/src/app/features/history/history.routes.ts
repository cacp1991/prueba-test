import type { Routes } from '@angular/router';
import { HISTORY_REPOSITORY } from './application/tokens/history.tokens';
import {
  DownloadHistoryPdfUseCase,
  GetHistoryUseCase,
  RetryHistoryAttemptUseCase,
} from './application/use-cases/history.use-cases';
import { HttpHistoryAdapter } from './infrastructure/adapters/http-history.adapter';
import { HistoryPage } from './presentation/pages/history.page';

export const HISTORY_ROUTES: Routes = [
  {
    path: '',
    component: HistoryPage,
    providers: [
      GetHistoryUseCase,
      RetryHistoryAttemptUseCase,
      DownloadHistoryPdfUseCase,
      {
        provide: HISTORY_REPOSITORY,
        useClass: HttpHistoryAdapter,
      },
    ],
  },
];
