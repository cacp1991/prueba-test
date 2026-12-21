import { describe, expect, it } from 'vitest';
import { CheckHealthUseCase } from './check-health.use-case.js';

describe('CheckHealthUseCase', () => {
  it('returns ok when database is unconfigured', async () => {
    const useCase = new CheckHealthUseCase({
      checkDatabase: async () => 'unconfigured',
    });

    const result = await useCase.execute('test');

    expect(result.status).toBe('ok');
    expect(result.database).toBe('unconfigured');
    expect(result.environment).toBe('test');
    expect(result.service).toBe('api');
  });

  it('returns degraded when database is disconnected', async () => {
    const useCase = new CheckHealthUseCase({
      checkDatabase: async () => 'disconnected',
    });

    const result = await useCase.execute('development');

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('disconnected');
  });
});
