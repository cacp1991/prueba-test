import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@supabase/supabase-js';
import type { UserProfileDto } from '@app/shared';
import { CurrentUser } from '../../../../shared/infrastructure/decorators/current-user.decorator.js';
import { SupabaseAuthGuard } from '../../../../shared/infrastructure/guards/supabase-auth.guard.js';
import { GetOrSyncProfileUseCase } from '../../application/use-cases/get-or-sync-profile.use-case.js';
import { UpdateProfileUseCase } from '../../application/use-cases/update-profile.use-case.js';
import { UpdateProfileRequestDto } from '../dto/update-profile.dto.js';

@ApiTags('Auth')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly getOrSyncProfileUseCase: GetOrSyncProfileUseCase,
    private readonly updateProfileUseCase: UpdateProfileUseCase,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Get or synchronize the authenticated user profile' })
  getMe(@CurrentUser() user: User): Promise<UserProfileDto> {
    const metadata = user.user_metadata as Record<string, string | undefined>;
    return this.getOrSyncProfileUseCase.execute({
      id: user.id,
      email: user.email ?? '',
      fullName: metadata?.['full_name'] ?? metadata?.['name'],
      avatarUrl: metadata?.['avatar_url'] ?? metadata?.['picture'] ?? null,
    });
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated user profile metadata' })
  updateMe(
    @CurrentUser() user: User,
    @Body() body: UpdateProfileRequestDto,
  ): Promise<UserProfileDto> {
    return this.updateProfileUseCase.execute(user.id, body);
  }
}
