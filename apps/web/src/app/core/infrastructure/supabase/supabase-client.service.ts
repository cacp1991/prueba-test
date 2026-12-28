import { inject, Injectable } from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '../../config/app-config.token';

@Injectable({ providedIn: 'root' })
export class SupabaseClientService {
  private readonly config = inject(APP_CONFIG);
  private readonly client: SupabaseClient | null;

  constructor() {
    this.client =
      this.config.supabaseUrl && this.config.supabaseAnonKey
        ? createClient(this.config.supabaseUrl, this.config.supabaseAnonKey, {
            auth: {
              flowType: 'pkce',
              detectSessionInUrl: true,
              persistSession: true,
              autoRefreshToken: true,
            },
          })
        : null;
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  getClient(): SupabaseClient {
    if (!this.client) {
      throw new Error('Supabase client is not configured in environment.');
    }
    return this.client;
  }

  async getAccessToken(): Promise<string | null> {
    if (!this.client) {
      return null;
    }
    const { data } = await this.client.auth.getSession();
    return data.session?.access_token ?? null;
  }
}
