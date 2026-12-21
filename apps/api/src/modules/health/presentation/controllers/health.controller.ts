import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthStatusDto } from '@app/shared';
import type { EnvConfig } from '../../../../config/env.config.js';
import { CheckHealthUseCase } from '../../application/use-cases/check-health.use-case.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly checkHealthUseCase: CheckHealthUseCase,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Check API and database health status' })
  async getHealth(): Promise<HealthStatusDto> {
    const environment = this.configService.get('NODE_ENV', { infer: true });
    const snapshot = await this.checkHealthUseCase.execute(environment);

    return {
      status: snapshot.status,
      service: snapshot.service,
      environment: snapshot.environment,
      database: snapshot.database,
      timestamp: snapshot.timestamp,
    };
  }
}
