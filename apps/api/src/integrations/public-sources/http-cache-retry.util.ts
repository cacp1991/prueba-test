/**
 * Entrada almacenada en `TtlResponseCache` con marca temporal de expiración.
 */
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Caché en memoria acotado (LRU simple con TTL) y soporte de respaldo *stale-on-error*.
 * Permite responder al instante ante consultas repetidas y sobrevivir a caídas o timeouts
 * temporales de APIs públicas externas (Gutendex, OpenAlex, Banco Mundial, datos.gov.co, Open-Meteo).
 */
export class TtlResponseCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(
    private readonly defaultTtlMs: number,
    private readonly maxEntries: number = 60,
  ) {}

  /** Devuelve el valor solo si aún no ha expirado, renovando su posición LRU. */
  getFresh(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;

    if (Date.now() >= entry.expiresAt) {
      return undefined;
    }

    // Re-inserta al final del Map para mantener orden LRU de uso reciente.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  /** Devuelve el último valor cacheado incluso si expiró (respaldo ante fallo externo). */
  getStale(key: string): T | undefined {
    return this.store.get(key)?.value;
  }

  /** Almacena un valor en caché expulsando la entrada menos reciente si supera `maxEntries`. */
  set(key: string, value: T, ttlMs: number = this.defaultTtlMs): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + Math.max(1, ttlMs),
    });
  }

  /** Elimina todas las entradas almacenadas. */
  clear(): void {
    this.store.clear();
  }
}

export interface FetchWithRetryOptions {
  /** Tiempo máximo de espera por intento en milisegundos. */
  timeoutMs: number;
  /** Número máximo de reintentos adicionales después del primer intento. */
  maxRetries?: number;
  /** Retraso base (ms) para backoff exponencial entre reintentos. */
  baseDelayMs?: number;
  /** Callback opcional para registrar cada reintento en logs. */
  onRetry?: (attempt: number, reason: string) => void;
}

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function isRetryableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === 'AbortError' ||
    err.name === 'TimeoutError' ||
    err.name === 'TypeError'
  );
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Ejecuta `fetch` con un timeout limpio por intento y reintentos con backoff exponencial
 * únicamente para errores transitorios (408, 429, 5xx, timeout o fallo de red).
 * Los errores permanentes 4xx (400, 401, 403, 404) se devuelven de inmediato sin reintentar.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: FetchWithRetryOptions,
): Promise<Response> {
  const maxRetries = Math.max(0, options.maxRetries ?? 2);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 500);
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      if (response.ok || !RETRYABLE_HTTP_STATUSES.has(response.status) || attempt === maxRetries) {
        return response;
      }

      options.onRetry?.(attempt + 1, `HTTP ${response.status}`);
    } catch (err) {
      lastError = err;
      if (!isRetryableError(err) || attempt === maxRetries) {
        throw err;
      }

      const reason = err instanceof Error ? err.message : String(err);
      options.onRetry?.(attempt + 1, reason);
    }

    const backoffMs = baseDelayMs > 0 ? baseDelayMs * 2 ** attempt + Math.floor(Math.random() * 150) : 0;
    await wait(backoffMs);
  }

  throw lastError instanceof Error ? lastError : new Error('Request failed after retries');
}
