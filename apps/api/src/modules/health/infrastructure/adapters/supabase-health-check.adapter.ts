import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../../shared/infrastructure/supabase/supabase.service.js';
import type {
  DatabaseHealthState,
  HealthCheckPort,
} from '../../domain/repositories/health-check.port.js';

@Injectable()
export class SupabaseHealthCheckAdapter implements HealthCheckPort {
  constructor(private readonly supabaseService: SupabaseService) {}

  async checkDatabase(): Promise<DatabaseHealthState> {
    if (!this.supabaseService.isConfigured) {
      return 'unconfigured';
    }

    try {
      const { error } = await this.supabaseService.getClient().auth.getSession();
      return error ? 'disconnected' : 'connected';
    } catch {
      return 'disconnected';
    }
  }
}
