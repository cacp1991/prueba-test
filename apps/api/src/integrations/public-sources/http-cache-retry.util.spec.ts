import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithRetry, TtlResponseCache } from './http-cache-retry.util.js';

describe('TtlResponseCache', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns fresh entries before TTL expires and stale entries afterwards', () => {
    vi.useFakeTimers();
    const cache = new TtlResponseCache<string>(1_000, 10);

    cache.set('k1', 'valor-1');
    expect(cache.getFresh('k1')).toBe('valor-1');

    vi.advanceTimersByTime(1_001);
    expect(cache.getFresh('k1')).toBeUndefined();
    expect(cache.getStale('k1')).toBe('valor-1');
  });

  it('evicts the least recently used entry when exceeding maxEntries', () => {
    const cache = new TtlResponseCache<number>(10_000, 2);

    cache.set('a', 1);
    cache.set('b', 2);
    // Tocar 'a' lo convierte en más reciente, por lo que 'b' debe ser expulsado.
    expect(cache.getFresh('a')).toBe(1);

    cache.set('c', 3);
    expect(cache.getFresh('a')).toBe(1);
    expect(cache.getFresh('b')).toBeUndefined();
    expect(cache.getFresh('c')).toBe(3);
  });
});

describe('fetchWithRetry', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries transient HTTP 503 responses and returns when a later attempt succeeds', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const onRetry = vi.fn();
    const response = await fetchWithRetry('https://example.org/test', {}, {
      timeoutMs: 30_000,
      maxRetries: 2,
      baseDelayMs: 0,
      onRetry,
    });

    expect(response.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledWith(1, 'HTTP 503');
  });

  it('retries timeout errors and succeeds on retry', async () => {
    const timeoutErr = new DOMException('Timed out', 'TimeoutError');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(timeoutErr)
      .mockResolvedValueOnce(new Response('recovered', { status: 200 }));

    const response = await fetchWithRetry('https://example.org/slow', {}, {
      timeoutMs: 30_000,
      maxRetries: 2,
      baseDelayMs: 0,
    });

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry permanent HTTP 404 errors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('not found', { status: 404 }));

    const response = await fetchWithRetry('https://example.org/missing', {}, {
      timeoutMs: 30_000,
      maxRetries: 2,
      baseDelayMs: 0,
    });

    expect(response.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws the last error after exhausting all retries on network failures', async () => {
    const networkErr = new TypeError('fetch failed');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(networkErr);

    await expect(
      fetchWithRetry('https://example.org/down', {}, {
        timeoutMs: 30_000,
        maxRetries: 2,
        baseDelayMs: 0,
      }),
    ).rejects.toThrow('fetch failed');

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
