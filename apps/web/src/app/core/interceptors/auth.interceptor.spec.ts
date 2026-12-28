import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import { SupabaseClientService } from '../infrastructure/supabase/supabase-client.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let getAccessTokenSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getAccessTokenSpy = vi.fn().mockResolvedValue('fake-jwt');

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: {
            production: false,
            apiBaseUrl: '/api/v1',
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
          },
        },
        {
          provide: SupabaseClientService,
          useValue: {
            isConfigured: true,
            getAccessToken: getAccessTokenSpy,
          },
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('attaches Bearer token to internal API requests', async () => {
    const promise = firstValueFrom(http.get('/api/v1/auth/me'));

    await Promise.resolve();
    const req = httpMock.expectOne('/api/v1/auth/me');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt');
    req.flush({ data: {} });

    await promise;
    expect(getAccessTokenSpy).toHaveBeenCalledTimes(1);
  });

  it('never leaks Bearer token to third-party domains', async () => {
    const externalUrls = [
      'https://api.lab.amplitude.com/sdk/v2/flags',
      'https://external.example/api/v1/auth/me',
    ];

    for (const url of externalUrls) {
      const promise = firstValueFrom(http.get(url));
      const req = httpMock.expectOne(url);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
      await promise;
    }

    expect(getAccessTokenSpy).not.toHaveBeenCalled();
  });
});
