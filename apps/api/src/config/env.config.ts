import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalEmail = z.preprocess(emptyToUndefined, z.string().email().optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());

const booleanString = z
  .union([z.boolean(), z.string()])
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    return value.toLowerCase() !== 'false' && value !== '0' && value.trim() !== '';
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Render injects PORT dynamically; falls back to API_PORT for local development.
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  API_PORT: z.coerce.number().int().positive().default(3000),
  WEB_ORIGIN: z.string().default('http://localhost:4200'),
  SUPABASE_URL: optionalUrl,
  SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('gemini-3.5-flash-lite,gemini-3.8-flash'),
  ),
  GROQ_API_KEY: optionalString,
  GROQ_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('qwen/qwen3.8-27b,openai/gpt-oss-120b,openai/gpt-oss-20b'),
  ),
  OPENROUTER_API_KEY: optionalString,
  OPENROUTER_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('openrouter/free'),
  ),
  // Prioridad de proveedores IA separados por coma (ej. "gemini,groq,openrouter")
  AI_PROVIDER_ORDER: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('gemini,groq,openrouter'),
  ),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(8_500),
  ATTEMPT_SYNC_TIME_BUDGET_MS: z.coerce.number().int().positive().default(9_000),
  OPENALEX_API_KEY: optionalString,
  OPENALEX_EMAIL: optionalEmail,
  GUTENDEX_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('https://gutendex.com'),
  ),
  GUTENDEX_TIMEOUT_MS: z.coerce.number().int().positive().default(8_000),
  GUTENDEX_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(1),
  GUTENDEX_CACHE_TTL_MS: z.coerce.number().int().positive().default(21_600_000),
  // Capa 1 — Fuentes abiertas para Razonamiento Cuantitativo
  WORLDBANK_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('https://api.worldbank.org/v2'),
  ),
  DATOS_GOV_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('https://www.datos.gov.co/resource'),
  ),
  DATOS_GOV_APP_TOKEN: optionalString,
  OPENMETEO_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('https://api.open-meteo.com/v1'),
  ),
  LECTURA_CRITICA_MIN_BANK_SIZE: z.coerce.number().int().positive().default(20),
  LECTURA_CRITICA_AUTO_GENERATE: booleanString.default(true),
  LECTURA_CRITICA_MIN_UNSEEN: z.coerce.number().int().positive().default(10),
  RAZONAMIENTO_CUANTITATIVO_MIN_BANK_SIZE: z.coerce.number().int().positive().default(20),
  RAZONAMIENTO_CUANTITATIVO_AUTO_GENERATE: booleanString.default(true),
  RAZONAMIENTO_CUANTITATIVO_MIN_UNSEEN: z.coerce.number().int().positive().default(10),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return result.data;
}
