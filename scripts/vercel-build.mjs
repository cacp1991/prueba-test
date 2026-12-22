import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envFilePath = path.join(root, 'apps/web/src/environments/environment.ts');

function normalizeApiBaseUrl(raw) {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(cleaned) && !cleaned.endsWith('/api/v1')) {
    return `${cleaned}/api/v1`;
  }
  return cleaned;
}

function escapeSingleQuoted(value) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

const rawApiUrl = process.env.PUBLIC_API_BASE_URL?.trim();
const rawSupabaseUrl = process.env.PUBLIC_SUPABASE_URL?.trim();
const rawSupabaseAnonKey = process.env.PUBLIC_SUPABASE_ANON_KEY?.trim();

if (rawApiUrl || rawSupabaseUrl || rawSupabaseAnonKey) {
  const current = readFileSync(envFilePath, 'utf8');
  const currentApiMatch = current.match(/apiBaseUrl:\s*'([^']*)'/);
  const currentSupaUrlMatch = current.match(/supabaseUrl:\s*'([^']*)'/);
  const currentSupaKeyMatch = current.match(/supabaseAnonKey:\s*'([^']*)'/);

  const apiBaseUrl = rawApiUrl
    ? normalizeApiBaseUrl(rawApiUrl)
    : (currentApiMatch?.[1] ?? '/api/v1');
  const supabaseUrl = rawSupabaseUrl ?? currentSupaUrlMatch?.[1] ?? '';
  const supabaseAnonKey = rawSupabaseAnonKey ?? currentSupaKeyMatch?.[1] ?? '';

  const content = [
    'export const environment = {',
    '  production: true,',
    `  apiBaseUrl: '${escapeSingleQuoted(apiBaseUrl)}',`,
    `  supabaseUrl: '${escapeSingleQuoted(supabaseUrl)}',`,
    `  supabaseAnonKey: '${escapeSingleQuoted(supabaseAnonKey)}',`,
    '};',
    '',
  ].join('\n');

  writeFileSync(envFilePath, content, 'utf8');
  console.log(
    `[vercel-build] Updated production environment.ts (apiBaseUrl set: ${Boolean(rawApiUrl)}, supabaseUrl set: ${Boolean(rawSupabaseUrl)}, supabaseAnonKey set: ${Boolean(rawSupabaseAnonKey)}).`,
  );
} else {
  console.log('[vercel-build] No PUBLIC_* overrides detected; keeping committed environment.ts.');
}

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
for (const args of [
  ['run', 'build:shared'],
  ['run', 'build:web'],
]) {
  const result = spawnSync(npmCmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
