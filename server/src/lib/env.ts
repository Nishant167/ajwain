/*
  Validates required configuration before the app is allowed to start.
  Import this module first (from index.ts) so a misconfigured deployment
  fails immediately with a clear message instead of booting into an
  insecure or broken state.
*/

type Env = {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  JWT_SECRET: string;
  DB_PATH: string;
  CORS_ORIGINS: string[];
};

const errors: string[] = [];

function required(name: string): string | undefined {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    errors.push(`  - ${name} is not set.`);
    return undefined;
  }
  return value;
}

const NODE_ENV = (process.env.NODE_ENV as Env['NODE_ENV']) ?? 'development';

const JWT_SECRET = required('JWT_SECRET');
if (JWT_SECRET && JWT_SECRET.length < 32) {
  errors.push('  - JWT_SECRET is too short. Use at least 32 random characters (e.g. `openssl rand -hex 32`).');
}
if (JWT_SECRET && /change-me|dev-secret|secret123|password/i.test(JWT_SECRET)) {
  errors.push('  - JWT_SECRET looks like a placeholder value. Generate a real random secret.');
}

const CORS_ORIGIN_RAW = process.env.CORS_ORIGIN;
if (!CORS_ORIGIN_RAW) {
  errors.push('  - CORS_ORIGIN is not set. Provide a comma-separated list of allowed frontend origins.');
}
if (CORS_ORIGIN_RAW === '*') {
  errors.push('  - CORS_ORIGIN cannot be "*". List explicit origins, e.g. https://app.example.com.');
}

if (errors.length > 0) {
  // eslint-disable-next-line no-console
  console.error(
    `\najwa-in refused to start because required configuration is missing or invalid:\n\n${errors.join('\n')}\n\n` +
      `See server/.env.example for the full list of variables and copy it to server/.env.\n`
  );
  process.exit(1);
}

export const env: Env = {
  NODE_ENV,
  PORT: Number(process.env.PORT ?? 4000),
  JWT_SECRET: JWT_SECRET!,
  DB_PATH: process.env.DB_PATH ?? './data/ajwa-in.db',
  CORS_ORIGINS: CORS_ORIGIN_RAW!.split(',').map((s) => s.trim()).filter(Boolean),
};
