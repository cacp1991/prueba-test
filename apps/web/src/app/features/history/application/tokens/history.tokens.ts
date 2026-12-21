import { InjectionToken } from '@angular/core';
import type { HistoryRepository } from '../../domain/repositories/history.repository';

export const HISTORY_REPOSITORY = new InjectionToken<HistoryRepository>('HISTORY_REPOSITORY');
