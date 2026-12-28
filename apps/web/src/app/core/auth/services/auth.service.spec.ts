import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Session } from '@supabase/supabase-js';
import { APP_CONFIG } from '../../config/app-config.token';
import { SupabaseClientService } from '../../infrastructure/supabase/supabase-client.service';
import { AuthService } from './auth.service';

const OAUTH_RETURN_URL_KEY = 'saberpro.oauth.returnUrl';

function buildSession(): Session {
  return {
    access_token: 'fake-access-token',
    refresh_token: 'fake-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'user-123',
      app_metadata: { provider: 'google' },
      user_metadata: { full_name: 'Ana Pérez', avatar_url: 'https://example.com/a.png' },
      aud: 'authenticated',
      created_at: '2026-01-01T00:00:00.000Z',
      email: 'ana@example.com',
    },
  };
}

describe('AuthService (Google OAuth)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let authMock: {
    signInWithOAuth: ReturnType<typeof vi.fn>;
    getSession: ReturnType<typeof vi.fn>;
    exchangeCodeForSession: ReturnType<typeof vi.fn>;
    onAuthStateChange: ReturnType<typeof vi.fn>;
    signOut: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    authMock = {
      signInWithOAuth: vi.fn().mockResolvedValue({ error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      exchangeCodeForSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    };

    const supabaseStub = {
      isConfigured: true,
      getClient: () => ({ auth: authMock }),
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: {
            production: false,
            apiBaseUrl: '/api/v1',
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
            googleClientId: 'test-client.apps.googleusercontent.com',
          },
        },
        { provide: SupabaseClientService, useValue: supabaseStub },
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('starts Google OAuth with callback redirect, account picker, and safe returnUrl', async () => {
    const result = await service.signInWithGoogle('/exams/start/lectura-critica');

    expect(result.error).toBeNull();
    expect(sessionStorage.getItem(OAUTH_RETURN_URL_KEY)).toBe('/exams/start/lectura-critica');
    expect(authMock.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
  });

  it('sanitizes external open-redirect returnUrl values to /dashboard', async () => {
    await service.signInWithGoogle('//evil.com/phish');
    expect(sessionStorage.getItem(OAUTH_RETURN_URL_KEY)).toBe('/dashboard');
  });

  it('validates returnUrl against open redirects and dangerous schemes', () => {
    expect(service.sanitizeReturnUrl('/exams/start/lectura-critica')).toBe(
      '/exams/start/lectura-critica',
    );
    expect(service.sanitizeReturnUrl('https://evil.com')).toBe('/dashboard');
    expect(service.sanitizeReturnUrl('//evil.com')).toBe('/dashboard');
    expect(service.sanitizeReturnUrl('/\\evil.com')).toBe('/dashboard');
    expect(service.sanitizeReturnUrl('javascript:alert(1)')).toBe('/dashboard');
  });

  it('translates OAuth callback errors into Spanish and returns login path', async () => {
    sessionStorage.setItem(OAUTH_RETURN_URL_KEY, '/exams/start/ingles');

    const result = await service.completeOAuthCallback(
      '?error=access_denied&error_description=access_denied',
      '',
    );

    expect(result.returnUrl).toBe('/auth/login');
    expect(result.error).toContain('Cancelaste o se denegó el acceso');
    expect(sessionStorage.getItem(OAUTH_RETURN_URL_KEY)).toBeNull();
  });

  it('exchanges PKCE code when session is initially null, syncs profile, and restores returnUrl', async () => {
    const session = buildSession();
    sessionStorage.setItem(OAUTH_RETURN_URL_KEY, '/exams/start/razonamiento-cuantitativo');
    authMock.getSession.mockResolvedValueOnce({ data: { session: null } });
    authMock.exchangeCodeForSession.mockResolvedValueOnce({ data: { session }, error: null });

    const promise = service.completeOAuthCallback('?code=pkce-code-123', '');

    // Flush microtasks so exchangeCodeForSession completes and triggers GET /api/v1/auth/me.
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const req = httpMock.expectOne('/api/v1/auth/me');
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        id: 'user-123',
        email: 'ana@example.com',
        fullName: 'Ana Pérez',
        avatarUrl: 'https://example.com/a.png',
        role: 'student',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    const result = await promise;
    expect(authMock.exchangeCodeForSession).toHaveBeenCalledWith('pkce-code-123');
    expect(result).toEqual({
      error: null,
      returnUrl: '/exams/start/razonamiento-cuantitativo',
    });
    expect(service.isAuthenticated()).toBe(true);
    expect(service.profile()?.fullName).toBe('Ana Pérez');
  });

  it('skips exchangeCodeForSession when Supabase already established the session', async () => {
    const session = buildSession();
    authMock.getSession.mockResolvedValueOnce({ data: { session } });

    const promise = service.completeOAuthCallback('?code=already-used-code', '');

    await Promise.resolve();
    await Promise.resolve();

    const req = httpMock.expectOne('/api/v1/auth/me');
    req.flush({
      data: {
        id: 'user-123',
        email: 'ana@example.com',
        fullName: 'Ana Pérez',
        avatarUrl: 'https://example.com/a.png',
        role: 'student',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    const result = await promise;
    expect(authMock.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(result).toEqual({ error: null, returnUrl: '/dashboard' });
    expect(service.isAuthenticated()).toBe(true);
  });
});
