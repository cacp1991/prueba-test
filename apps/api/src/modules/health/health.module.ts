import { Module } from '@nestjs/common';
import { CheckHealthUseCase } from './application/use-cases/check-health.use-case.js';
import { HEALTH_CHECK_PORT } from './domain/repositories/health-check.port.js';
import { SupabaseHealthCheckAdapter } from './infrastructure/adapters/supabase-health-check.adapter.js';
import { HealthController } from './presentation/controllers/health.controller.js';

@Module({
  controllers: [HealthController],
  providers: [
    CheckHealthUseCase,
    {
      provide: HEALTH_CHECK_PORT,
      useClass: SupabaseHealthCheckAdapter,
    },
  ],
})
export class HealthModule {}
