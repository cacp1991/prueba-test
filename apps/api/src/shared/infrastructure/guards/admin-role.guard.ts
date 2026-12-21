import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from './supabase-auth.guard.js';
import { SupabaseService } from '../supabase/supabase.service.js';

@Injectable()
export class AdminRoleGuard implements CanActivate {
  constructor(private readonly supabaseService: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new ForbiddenException('Admin access requires an authenticated user.');
    }

    const { data, error } = await this.supabaseService
      .getAdminClient()
      .from('profiles')
      .select('role')
      .eq('id', request.user.id)
      .maybeSingle();

    if (error || data?.role !== 'admin') {
      throw new ForbiddenException('Administrator privileges are required for this action.');
    }

    return true;
  }
}
