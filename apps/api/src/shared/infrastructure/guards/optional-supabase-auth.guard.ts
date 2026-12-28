import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from './supabase-auth.guard.js';
import { SupabaseService } from '../supabase/supabase.service.js';

/**
 * Attaches `request.user` when a valid Supabase Bearer token is present,
 * but allows anonymous requests to proceed without throwing 401.
 */
@Injectable()
export class OptionalSupabaseAuthGuard implements CanActivate {
  constructor(private readonly supabaseService: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      request.user = undefined;
      return true;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      request.user = undefined;
      return true;
    }

    try {
      const { data, error } = await this.supabaseService.getClient().auth.getUser(token);
      request.user = !error && data.user ? data.user : undefined;
    } catch {
      request.user = undefined;
    }

    return true;
  }
}
