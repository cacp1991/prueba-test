import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { ApiResponse, UserProfileDto } from '@app/shared';
import type { Session, User } from '@supabase/supabase-js';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config.token';
import { SupabaseClientService } from '../../infrastructure/supabase/supabase-client.service';

export type ProfileAvatarKey = 'leaf' | 'book' | 'sparkles';

const OAUTH_RETURN_URL_KEY = 'saberpro.oauth.returnUrl';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabaseService = inject(SupabaseClientService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private readonly sessionState = signal<Session | null>(null);
  private readonly profileState = signal<UserProfileDto | null>(null);
  private readonly initializedState = signal(false);
  private initPromise: Promise<void> | null = null;
  private listenerRegistered = false;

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

    this.registerAuthStateListener(client);
    this.initializedState.set(true);
  }

  private registerAuthStateListener(client: ReturnType<SupabaseClientService['getClient']>): void {
    if (this.listenerRegistered) return;
    this.listenerRegistered = true;

    client.auth.onAuthStateChange((_event, session) => {
      this.sessionState.set(session ?? null);
      if (session) {
        void this.loadProfile();
      } else {
        this.profileState.set(null);
      }
    });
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
    return { error: error ? this.formatAuthError(error.message) : null };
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
      return { error: this.formatAuthError(error.message), requiresConfirmation: false };
    }

    return { error: null, requiresConfirmation: data.session === null };
  }

  async signInWithGoogle(returnUrl?: string): Promise<{ error: string | null }> {
    if (!this.supabaseService.isConfigured) {
      return {
        error:
          'Supabase no está configurado en environment.development.ts (agrega supabaseUrl y supabaseAnonKey).',
      };
    }

    this.persistOAuthReturnUrl(returnUrl);

    const { error } = await this.supabaseService.getClient().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    return { error: error ? this.formatAuthError(error.message) : null };
  }

  async completeOAuthCallback(
    search: string,
    hash: string,
  ): Promise<{ error: string | null; returnUrl: string }> {
    const queryParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const storedReturnUrl = this.consumeOAuthReturnUrl();

    const rawErrorDescription =
      queryParams.get('error_description') ?? hashParams.get('error_description');
    const rawError = queryParams.get('error') ?? hashParams.get('error');
    if (rawErrorDescription || rawError) {
      return {
        error: this.formatAuthError(rawErrorDescription ?? rawError ?? 'access_denied'),
        returnUrl: '/auth/login',
      };
    }

    if (!this.supabaseService.isConfigured) {
      return {
        error:
          'Supabase no está configurado en environment.development.ts (agrega supabaseUrl y supabaseAnonKey).',
        returnUrl: '/auth/login',
      };
    }

    const client = this.supabaseService.getClient();
    const { data } = await client.auth.getSession();
    let session = data.session ?? null;

    const code = queryParams.get('code');
    if (!session && code) {
      // With detectSessionInUrl: true, Supabase may exchange the single-use PKCE code concurrently.
      const { data: exchangeData, error: exchangeError } =
        await client.auth.exchangeCodeForSession(code);
      if (exchangeData?.session) {
        session = exchangeData.session;
      } else if (exchangeError) {
        const recheck = await client.auth.getSession();
        session = recheck.data.session ?? null;
      }
    }

    if (!session) {
      session = await this.waitForOAuthSession(3500);
    }

    if (session) {
      this.registerAuthStateListener(client);
      this.sessionState.set(session);
      this.initializedState.set(true);
      await this.loadProfile();
      return { error: null, returnUrl: storedReturnUrl };
    }

    return {
      error:
        'No se pudo completar el inicio de sesión con Google. Verifica que la URL de redirección esté autorizada en Supabase y Google Cloud.',
      returnUrl: '/auth/login',
    };
  }

  private waitForOAuthSession(timeoutMs: number): Promise<Session | null> {
    const client = this.supabaseService.getClient();
    return new Promise<Session | null>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const { data } = client.auth.onAuthStateChange((_event, session) => {
        if (session && !settled) {
          settled = true;
          if (timer) clearTimeout(timer);
          data.subscription.unsubscribe();
          resolve(session);
        }
      });

      timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          data.subscription.unsubscribe();
          resolve(null);
        }
      }, timeoutMs);
    });
  }

  private persistOAuthReturnUrl(returnUrl?: string): void {
    try {
      if (returnUrl) {
        sessionStorage.setItem(OAUTH_RETURN_URL_KEY, this.sanitizeReturnUrl(returnUrl));
      } else {
        sessionStorage.removeItem(OAUTH_RETURN_URL_KEY);
      }
    } catch {
      // Non-fatal when storage is unavailable.
    }
  }

  private consumeOAuthReturnUrl(): string {
    try {
      const raw = sessionStorage.getItem(OAUTH_RETURN_URL_KEY);
      sessionStorage.removeItem(OAUTH_RETURN_URL_KEY);
      return this.sanitizeReturnUrl(raw);
    } catch {
      return '/dashboard';
    }
  }

  sanitizeReturnUrl(url: string | null | undefined): string {
    if (!url) return '/dashboard';
    const trimmed = url.trim();
    if (
      !trimmed.startsWith('/') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('/\\') ||
      this.hasControlChar(trimmed)
    ) {
      return '/dashboard';
    }
    return trimmed;
  }

  private hasControlChar(value: string): boolean {
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code <= 0x1f || code === 0x7f) {
        return true;
      }
    }
    return false;
  }

  private formatAuthError(message: string): string {
    const normalized = message.toLowerCase();
    if (normalized.includes('provider is not enabled')) {
      return 'El inicio de sesión con Google no está habilitado en Supabase. Activa el proveedor Google en Authentication > Providers.';
    }
    if (normalized.includes('redirect_uri_mismatch')) {
      return 'La URL de redirección no coincide con la autorizada en Google Cloud Console.';
    }
    if (normalized.includes('access_denied')) {
      return 'Cancelaste o se denegó el acceso con tu cuenta de Google.';
    }
    if (normalized.includes('bad_oauth_state') || normalized.includes('oauth state')) {
      return 'La sesión de autenticación expiró. Intenta iniciar sesión con Google nuevamente.';
    }
    if (normalized.includes('invalid login credentials')) {
      return 'Correo o contraseña incorrectos.';
    }
    if (normalized.includes('email not confirmed')) {
      return 'Debes confirmar tu correo electrónico antes de iniciar sesión.';
    }
    if (normalized.includes('user already registered')) {
      return 'Ya existe una cuenta registrada con este correo electrónico.';
    }
    return message;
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
