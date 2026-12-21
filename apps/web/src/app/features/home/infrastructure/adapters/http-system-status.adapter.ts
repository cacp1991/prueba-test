import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ApiResponse, HealthStatusDto } from '@app/shared';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../../../../core/config/app-config.token';
import type { SystemStatus } from '../../domain/models/system-status.model';
import type { SystemStatusRepository } from '../../domain/repositories/system-status.repository';

@Injectable()
export class HttpSystemStatusAdapter implements SystemStatusRepository {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  async getHealth(): Promise<SystemStatus> {
    const response = await firstValueFrom(
      this.http.get<ApiResponse<HealthStatusDto>>(`${this.config.apiBaseUrl}/health`),
    );

    return {
      status: response.data.status,
      service: response.data.service,
      environment: response.data.environment,
      database: response.data.database,
      timestamp: response.data.timestamp,
    };
  }
}
