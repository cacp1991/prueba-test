import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));
const envFilePath = resolve(currentDir, '../src/environments/environment.ts');

const envVars = {
  apiBaseUrl: process.env['API_BASE_URL']?.trim(),
  supabaseUrl: process.env['SUPABASE_URL']?.trim(),
  supabaseAnonKey: process.env['SUPABASE_ANON_KEY']?.trim(),
  googleClientId: process.env['GOOGLE_CLIENT_ID']?.trim(),
};

if (Object.values(envVars).every((val) => !val)) {
  console.log('[configure-env] No deployment env overrides provided; keeping environment.ts as-is.');
  process.exit(0);
}

const currentSource = readFileSync(envFilePath, 'utf8');

function extractField(fieldName, fallback = '') {
  const match = currentSource.match(new RegExp(`${fieldName}:\\s*'([^']*)'`));
  return match?.[1] ?? fallback;
}

function normalizeApiBaseUrl(raw) {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(cleaned) && !cleaned.endsWith('/api/v1')) {
    return `${cleaned}/api/v1`;
  }
  return cleaned;
}

const apiBaseUrl = normalizeApiBaseUrl(envVars.apiBaseUrl ?? extractField('apiBaseUrl', '/api/v1'));
const supabaseUrl = envVars.supabaseUrl ?? extractField('supabaseUrl');
const supabaseAnonKey = envVars.supabaseAnonKey ?? extractField('supabaseAnonKey');
const rawGoogleClientId = envVars.googleClientId ?? extractField('googleClientId');
const googleClientId = rawGoogleClientId.replace(/^https?:\/\//i, '');

const output = `export const environment = {
  production: true,
  apiBaseUrl: ${JSON.stringify(apiBaseUrl)},
  supabaseUrl: ${JSON.stringify(supabaseUrl)},
  supabaseAnonKey: ${JSON.stringify(supabaseAnonKey)},
  googleClientId: ${JSON.stringify(googleClientId)},
};
`;

writeFileSync(envFilePath, output, 'utf8');
console.log(`[configure-env] Updated environment.ts (apiBaseUrl=${apiBaseUrl}).`);
