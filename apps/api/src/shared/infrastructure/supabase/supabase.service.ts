import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from '../../../config/env.config.js';

@Injectable()
export class SupabaseService {
  private readonly adminClient: SupabaseClient | null;
  private readonly publicClient: SupabaseClient | null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const url = this.configService.get('SUPABASE_URL', { infer: true });
    const anonKey = this.configService.get('SUPABASE_ANON_KEY', { infer: true });
    const serviceRoleKey = this.configService.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true });

    this.publicClient =
      url && anonKey
        ? createClient(url, anonKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;

    this.adminClient =
      url && serviceRoleKey
        ? createClient(url, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;
  }

  get isConfigured(): boolean {
    return this.adminClient !== null || this.publicClient !== null;
  }

  getClient(): SupabaseClient {
    if (!this.publicClient) {
      throw new Error('Supabase public client is not configured. Check SUPABASE_URL and SUPABASE_ANON_KEY.');
    }
    return this.publicClient;
  }

  getAdminClient(): SupabaseClient {
    if (!this.adminClient) {
      throw new Error(
        'Supabase admin client is not configured. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      );
    }
    return this.adminClient;
  }
}
