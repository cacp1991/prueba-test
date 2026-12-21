import { Module } from '@nestjs/common';
import { GetOrSyncProfileUseCase } from './application/use-cases/get-or-sync-profile.use-case.js';
import { UpdateProfileUseCase } from './application/use-cases/update-profile.use-case.js';
import { PROFILE_REPOSITORY } from './domain/repositories/profile.repository.js';
import { SupabaseProfileAdapter } from './infrastructure/adapters/supabase-profile.adapter.js';
import { AuthController } from './presentation/controllers/auth.controller.js';

@Module({
  controllers: [AuthController],
  providers: [
    GetOrSyncProfileUseCase,
    UpdateProfileUseCase,
    {
      provide: PROFILE_REPOSITORY,
      useClass: SupabaseProfileAdapter,
    },
  ],
})
export class AuthModule {}
