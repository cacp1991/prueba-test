import { InjectionToken } from '@angular/core';
import type { SystemStatusRepository } from '../../domain/repositories/system-status.repository';

export const SYSTEM_STATUS_REPOSITORY = new InjectionToken<SystemStatusRepository>(
  'SYSTEM_STATUS_REPOSITORY',
);
