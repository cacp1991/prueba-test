import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import type { Request } from 'express';
import { UnauthorizedDomainError } from '../../domain/errors/domain.error.js';
import { SupabaseService } from '../supabase/supabase.service.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(private readonly supabaseService: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedDomainError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedDomainError('Missing bearer token');
    }

    const { data, error } = await this.supabaseService.getClient().auth.getUser(token);
    if (error || !data.user) {
      throw new UnauthorizedDomainError('Invalid or expired access token');
    }

    request.user = data.user;
    return true;
  }
}
