import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(__dirname, '..');

// Minimal .env loader (no extra dependency). Real environment variables win.
const envFile = path.join(rootDir, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf-8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!match || line.trim().startsWith('#')) continue;
    const [, key, raw] = match;
    if (process.env[key] === undefined) {
      process.env[key] = raw.replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}

const env = process.env;

// Booking slots are computed in local time - default to the salons' timezone.
if (!env.TZ) env.TZ = 'Europe/Warsaw';

export const config = {
  env: env.NODE_ENV || 'development',
  isProduction: env.NODE_ENV === 'production',
  host: env.HOST || '0.0.0.0',
  port: Number(env.PORT) || 3001,
  dbPath: path.resolve(rootDir, env.DB_PATH || 'server/data/rezerwo.db'),
  // Comma-separated list of allowed origins. Empty = same-origin only in production, any in development.
  corsOrigins: (env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  seed: env.SEED_DEMO_DATA !== 'false',
  distDir: path.join(rootDir, 'dist'),
};
