import { Inject, Injectable } from '@nestjs/common';
import { HealthSnapshot } from '../../domain/entities/health-snapshot.entity.js';
import {
  HEALTH_CHECK_PORT,
  type HealthCheckPort,
} from '../../domain/repositories/health-check.port.js';

@Injectable()
export class CheckHealthUseCase {
  constructor(
    @Inject(HEALTH_CHECK_PORT)
    private readonly healthCheckPort: HealthCheckPort,
  ) {}

  async execute(environment: string): Promise<HealthSnapshot> {
    const database = await this.healthCheckPort.checkDatabase();
    const status = database === 'disconnected' ? 'degraded' : 'ok';

    return new HealthSnapshot({
      status,
      service: 'api',
      environment,
      database,
      timestamp: new Date().toISOString(),
    });
  }
}
