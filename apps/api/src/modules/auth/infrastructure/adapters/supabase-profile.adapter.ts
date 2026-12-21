import { Injectable } from '@nestjs/common';
import type { UpdateProfileDto, UserProfileDto, UserRole } from '@app/shared';
import { NotFoundDomainError } from '../../../../shared/domain/errors/domain.error.js';
import { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import type { ProfileRepository } from '../../domain/repositories/profile.repository.js';

interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

@Injectable()
export class SupabaseProfileAdapter implements ProfileRepository {
  constructor(private readonly supabaseService: SupabaseService) {}

  private mapRow(row: ProfileRow): UserProfileDto {
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      avatarUrl: row.avatar_url,
      role: row.role,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async getOrSync(user: {
    id: string;
    email: string;
    fullName?: string;
    avatarUrl?: string | null;
  }): Promise<UserProfileDto> {
    const admin = this.supabaseService.getAdminClient();
    const { data: existing } = await admin
      .from('profiles')
      .select('id, email, full_name, avatar_url, role, created_at, updated_at')
      .eq('id', user.id)
      .maybeSingle();

    if (existing) {
      return this.mapRow(existing as ProfileRow);
    }

    const fallbackName = user.fullName || user.email.split('@')[0] || 'Estudiante';
    const { data, error } = await admin
      .from('profiles')
      .insert({
        id: user.id,
        email: user.email,
        full_name: fallbackName,
        avatar_url: user.avatarUrl ?? null,
        role: 'student',
      })
      .select('id, email, full_name, avatar_url, role, created_at, updated_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Failed to synchronize user profile.');
    }

    return this.mapRow(data as ProfileRow);
  }

  async update(userId: string, payload: UpdateProfileDto): Promise<UserProfileDto> {
    const admin = this.supabaseService.getAdminClient();
    const updateData: Record<string, unknown> = {};
    if (payload.fullName !== undefined) updateData['full_name'] = payload.fullName.trim();
    if (payload.avatarUrl !== undefined) updateData['avatar_url'] = payload.avatarUrl;

    const { data, error } = await admin
      .from('profiles')
      .update(updateData)
      .eq('id', userId)
      .select('id, email, full_name, avatar_url, role, created_at, updated_at')
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      throw new NotFoundDomainError('User profile not found.');
    }

    return this.mapRow(data as ProfileRow);
  }
}
