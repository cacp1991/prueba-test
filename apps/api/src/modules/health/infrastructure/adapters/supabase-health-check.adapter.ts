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
      const client = this.resolveClient();
      const { error } = await client
        .from('exam_modules')
        .select('id', { head: true, count: 'exact' })
        .limit(1)
        .abortSignal(AbortSignal.timeout(3_000));
      return error ? 'disconnected' : 'connected';
    } catch {
      return 'disconnected';
    }
  }

  private resolveClient() {
    try {
      return this.supabaseService.getAdminClient();
    } catch {
      return this.supabaseService.getClient();
    }
  }
}
