import { computed, inject, Injectable, signal } from '@angular/core';
import type { Session, User } from '@supabase/supabase-js';
import { SupabaseClientService } from '../../infrastructure/supabase/supabase-client.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabaseService = inject(SupabaseClientService);

  private readonly sessionState = signal<Session | null>(null);
  private readonly initializedState = signal(false);
  private initPromise: Promise<void> | null = null;

  readonly session = this.sessionState.asReadonly();
  readonly user = computed<User | null>(() => this.sessionState()?.user ?? null);
  readonly isAuthenticated = computed(() => this.sessionState() !== null);
  readonly isConfigured = computed(() => this.supabaseService.isConfigured);
  readonly initialized = this.initializedState.asReadonly();

  ensureInitialized(): Promise<void> {
    if (this.initializedState()) {
      return Promise.resolve();
    }
    if (!this.initPromise) {
      this.initPromise = this.bootstrap();
    }
    return this.initPromise;
  }

  private async bootstrap(): Promise<void> {
    if (!this.supabaseService.isConfigured) {
      this.initializedState.set(true);
      return;
    }

    const client = this.supabaseService.getClient();
    const { data } = await client.auth.getSession();
    this.sessionState.set(data.session ?? null);

    client.auth.onAuthStateChange((_event, session) => {
      this.sessionState.set(session ?? null);
    });

    this.initializedState.set(true);
  }

  async signInWithEmail(email: string, password: string): Promise<{ error: string | null }> {
    if (!this.supabaseService.isConfigured) {
      return {
        error:
          'Supabase no está configurado en environment.development.ts (agrega supabaseUrl y supabaseAnonKey).',
      };
    }

    const { error } = await this.supabaseService.getClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return { error: error ? error.message : null };
  }

  async signUpWithEmail(
    fullName: string,
    email: string,
    password: string,
  ): Promise<{ error: string | null; requiresConfirmation: boolean }> {
    if (!this.supabaseService.isConfigured) {
      return {
        error:
          'Supabase no está configurado en environment.development.ts (agrega supabaseUrl y supabaseAnonKey).',
        requiresConfirmation: false,
      };
    }

    const { data, error } = await this.supabaseService.getClient().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      return { error: error.message, requiresConfirmation: false };
    }

    return { error: null, requiresConfirmation: data.session === null };
  }

  async signInWithGoogle(): Promise<{ error: string | null }> {
    if (!this.supabaseService.isConfigured) {
      return {
        error:
          'Supabase no está configurado en environment.development.ts (agrega supabaseUrl y supabaseAnonKey).',
      };
    }

    const { error } = await this.supabaseService.getClient().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    return { error: error ? error.message : null };
  }

  async sendPasswordReset(email: string): Promise<{ error: string | null }> {
    if (!this.supabaseService.isConfigured) {
      return { error: 'Supabase no está configurado.' };
    }

    const { error } = await this.supabaseService.getClient().auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      },
    );
    return { error: error ? error.message : null };
  }

  async updatePassword(newPassword: string): Promise<{ error: string | null }> {
    if (!this.supabaseService.isConfigured) {
      return { error: 'Supabase no está configurado.' };
    }

    const { error } = await this.supabaseService.getClient().auth.updateUser({
      password: newPassword,
    });
    return { error: error ? error.message : null };
  }

  async signOut(): Promise<void> {
    if (this.supabaseService.isConfigured) {
      await this.supabaseService.getClient().auth.signOut();
    }
    this.sessionState.set(null);
  }
}
