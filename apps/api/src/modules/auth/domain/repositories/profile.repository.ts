import type { UpdateProfileDto, UserProfileDto } from '@app/shared';

export const PROFILE_REPOSITORY = Symbol('PROFILE_REPOSITORY');

export interface ProfileRepository {
  getOrSync(user: { id: string; email: string; fullName?: string; avatarUrl?: string | null }): Promise<UserProfileDto>;
  update(userId: string, payload: UpdateProfileDto): Promise<UserProfileDto>;
}
