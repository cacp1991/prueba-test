import { Inject, Injectable } from '@nestjs/common';
import type { UserProfileDto } from '@app/shared';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../../domain/repositories/profile.repository.js';

@Injectable()
export class GetOrSyncProfileUseCase {
  constructor(@Inject(PROFILE_REPOSITORY) private readonly profileRepository: ProfileRepository) {}

  execute(user: {
    id: string;
    email: string;
    fullName?: string;
    avatarUrl?: string | null;
  }): Promise<UserProfileDto> {
    return this.profileRepository.getOrSync(user);
  }
}
