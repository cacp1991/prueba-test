import { inject, Injectable } from '@angular/core';
import type { SystemStatus } from '../../domain/models/system-status.model';
import { SYSTEM_STATUS_REPOSITORY } from '../tokens/system-status.tokens';

@Injectable()
export class GetSystemStatusUseCase {
  private readonly repository = inject(SYSTEM_STATUS_REPOSITORY);

  execute(): Promise<SystemStatus> {
    return this.repository.getHealth();
  }
}
