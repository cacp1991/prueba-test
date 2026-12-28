import { type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { SupabaseService } from '../src/shared/infrastructure/supabase/supabase.service.js';

const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_TOKEN = 'valid-student-token';
const OTHER_OWNER_ID = '99999999-9999-4999-8999-999999999999';
const OTHER_ATTEMPT_ID = '22222222-2222-4222-8222-222222222222';

interface QueryResult {
  data: unknown;
  error: null;
  count?: number;
}

function createProfileRow(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    id: STUDENT_ID,
    email: 'student@example.com',
    full_name: 'Student',
    avatar_url: null,
    role: 'student',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function createMockAdminClient(): { from: (table: string) => unknown } {
  return {
    from(table: string) {
      const filters = new Map<string, unknown>();
      let updatePayload: Record<string, unknown> | null = null;

      const resolveSingle = (): QueryResult => {
        if (table === 'profiles') {
          if (filters.get('id') === STUDENT_ID) {
            return { data: createProfileRow(updatePayload ?? undefined), error: null };
          }
          return { data: null, error: null };
        }
        if (table === 'exam_attempts') {
          if (
            filters.get('id') === OTHER_ATTEMPT_ID &&
            filters.get('user_id') === OTHER_OWNER_ID
          ) {
            return {
              data: {
                id: OTHER_ATTEMPT_ID,
                user_id: OTHER_OWNER_ID,
                module_id: '33333333-3333-4333-8333-333333333333',
                status: 'in_progress',
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }
        return { data: null, error: null };
      };

      const resolveMany = (): QueryResult => ({ data: [], error: null, count: 0 });

      const queryPromise = Promise.resolve(resolveMany());
      const builder = Object.assign(queryPromise, {
        select: () => builder,
        update: (payload: Record<string, unknown>) => {
          updatePayload = payload;
          return builder;
        },
        eq: (column: string, value: unknown) => {
          filters.set(column, value);
          return builder;
        },
        order: () => builder,
        range: () => Promise.resolve(resolveMany()),
        gte: () => builder,
        lte: () => builder,
        maybeSingle: () => Promise.resolve(resolveSingle()),
        single: () => Promise.resolve(resolveSingle()),
      });

      return builder;
    },
  };
}

function createMockSupabaseService(): Partial<SupabaseService> {
  const adminClient = createMockAdminClient();
  return {
    getClient: () =>
      ({
        auth: {
          getUser: (token: string) => {
            if (token === STUDENT_TOKEN) {
              return Promise.resolve({
                data: {
                  user: {
                    id: STUDENT_ID,
                    email: 'student@example.com',
                    user_metadata: { full_name: 'Student' },
                    app_metadata: {},
                    aud: 'authenticated',
                    created_at: '2026-01-01T00:00:00.000Z',
                  },
                },
                error: null,
              });
            }
            return Promise.resolve({
              data: { user: null },
              error: { message: 'Invalid JWT' },
            });
          },
        },
      }) as unknown as ReturnType<SupabaseService['getClient']>,
    getAdminClient: () => adminClient as unknown as ReturnType<SupabaseService['getAdminClient']>,
  };
}

describe('API Cybersecurity & Access Control (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SupabaseService)
      .useValue(createMockSupabaseService())
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('sets hardened security headers and hides x-powered-by', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects unauthenticated, non-Bearer, and invalid-token requests with 401', async () => {
    const protectedEndpoints: Array<{ method: 'get' | 'post'; path: string }> = [
      { method: 'get', path: '/api/v1/auth/me' },
      { method: 'get', path: '/api/v1/modules/lectura-critica' },
      { method: 'post', path: '/api/v1/attempts' },
      { method: 'get', path: `/api/v1/attempts/${OTHER_ATTEMPT_ID}` },
      { method: 'get', path: `/api/v1/attempts/${OTHER_ATTEMPT_ID}/pdf` },
      { method: 'get', path: '/api/v1/history' },
      { method: 'post', path: '/api/v1/content-ingestion/import' },
    ];

    for (const endpoint of protectedEndpoints) {
      await request(app.getHttpServer())[endpoint.method](endpoint.path).expect(401);
      await request(app.getHttpServer())
        [endpoint.method](endpoint.path)
        .set('Authorization', 'Basic abc')
        .expect(401);
      await request(app.getHttpServer())
        [endpoint.method](endpoint.path)
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);
    }
  });

  it('blocks students from admin-only content ingestion endpoints with 403', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/content-ingestion/import')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ moduleSlug: 'lectura-critica', stimuli: [], questions: [] })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/content-ingestion/sync/parametric')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ moduleSlug: 'razonamiento-cuantitativo', count: 1 })
      .expect(403);
  });

  it('blocks role mass-assignment on PATCH /api/v1/auth/me with 400', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ fullName: 'Hacker', role: 'admin' })
      .expect(400);
  });

  it('validates avatarUrl protocol and allows preset avatars on PATCH /api/v1/auth/me', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ avatarUrl: 'javascript:alert(1)' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ avatarUrl: 'http://evil.example/x.png' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ avatarUrl: 'avatar:book' })
      .expect(200);
  });

  it('rejects malformed UUID parameters with 400', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/attempts/not-a-uuid')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .expect(400);
  });

  it('prevents IDOR access to another user attempt with 404', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/attempts/${OTHER_ATTEMPT_ID}`)
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .expect(404);
  });

  it('allows only configured CORS origin', async () => {
    const allowedRes = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:4200')
      .expect(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('http://localhost:4200');

    const deniedRes = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example')
      .expect(200);
    expect(deniedRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sets Cache-Control: no-store on private API responses', async () => {
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .expect(200);
    expect(meRes.headers['cache-control']).toBe('no-store');

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/history')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .expect(200);
    expect(historyRes.headers['cache-control']).toBe('no-store');
  });
});
