import { Inject, Injectable } from '@nestjs/common';
import type { UpdateProfileDto, UserProfileDto } from '@app/shared';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../../domain/repositories/profile.repository.js';

@Injectable()
export class UpdateProfileUseCase {
  constructor(@Inject(PROFILE_REPOSITORY) private readonly profileRepository: ProfileRepository) {}

  execute(userId: string, payload: UpdateProfileDto): Promise<UserProfileDto> {
    return this.profileRepository.update(userId, payload);
  }
}
