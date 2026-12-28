import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { ApiResponse, UserProfileDto } from '@app/shared';
import type { Session, User } from '@supabase/supabase-js';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config.token';
import { SupabaseClientService } from '../../infrastructure/supabase/supabase-client.service';

export type ProfileAvatarKey = 'leaf' | 'book' | 'sparkles';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabaseService = inject(SupabaseClientService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private readonly sessionState = signal<Session | null>(null);
  private readonly profileState = signal<UserProfileDto | null>(null);
  private readonly initializedState = signal(false);
  private initPromise: Promise<void> | null = null;

  readonly session = this.sessionState.asReadonly();
  readonly profile = this.profileState.asReadonly();
  readonly user = computed<User | null>(() => this.sessionState()?.user ?? null);
  readonly isAuthenticated = computed(() => this.sessionState() !== null);
  readonly isConfigured = computed(() => this.supabaseService.isConfigured);
  readonly initialized = this.initializedState.asReadonly();

  readonly fullName = computed<string>(() => {
    const profileName = this.profileState()?.fullName?.trim();
    if (profileName) return profileName;
    const meta = this.user()?.user_metadata as Record<string, string | undefined> | undefined;
    const metaName = meta?.['full_name']?.trim() ?? meta?.['name']?.trim();
    if (metaName) return metaName;
    const email = this.user()?.email;
    return email ? email.split('@')[0] : 'Estudiante';
  });

  readonly displayName = computed<string>(() => {
    const full = this.fullName();
    return full.split(/\s+/)[0] || full;
  });

  readonly avatarKey = computed<ProfileAvatarKey>(() => {
    const url = this.profileState()?.avatarUrl;
    if (url === 'avatar:book') return 'book';
    if (url === 'avatar:sparkles') return 'sparkles';
    return 'leaf';
  });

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

    if (data.session) {
      void this.loadProfile();
    }

    client.auth.onAuthStateChange((_event, session) => {
      this.sessionState.set(session ?? null);
      if (session) {
        void this.loadProfile();
      } else {
        this.profileState.set(null);
      }
    });

    this.initializedState.set(true);
  }

  async loadProfile(): Promise<void> {
    if (!this.sessionState()) return;
    try {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<UserProfileDto>>(`${this.config.apiBaseUrl}/auth/me`),
      );
      this.profileState.set(res.data);
    } catch {
      // Non-fatal: UI gracefully falls back to Supabase user metadata.
    }
  }

  async updateProfile(
    fullName: string,
    avatarKey: ProfileAvatarKey,
  ): Promise<{ error: string | null }> {
    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      return { error: 'Ingresa un nombre válido (mínimo 2 caracteres).' };
    }

    try {
      const res = await firstValueFrom(
        this.http.patch<ApiResponse<UserProfileDto>>(`${this.config.apiBaseUrl}/auth/me`, {
          fullName: trimmed,
          avatarUrl: `avatar:${avatarKey}`,
        }),
      );
      this.profileState.set(res.data);
      return { error: null };
    } catch {
      return { error: 'No fue posible actualizar tu perfil. Intenta de nuevo.' };
    }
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
    this.profileState.set(null);
  }
}
