/**
 * Schreibt .env.online-e2e.local (gitignored) mit den Werten des LOKALEN Supabase-Stacks (`npx supabase status`).
 * Nur für lokale End-to-End-Tests – enthält ausschliesslich lokale Demo-Schlüssel.
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const out = execSync('npx supabase status -o env', { encoding: 'utf-8' });
const env = Object.fromEntries(
  out
    .split('\n')
    .map((l) => l.match(/^([A-Z_]+)="?([^"]*)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
if (!env.API_URL || !env.PUBLISHABLE_KEY) throw new Error('Lokales Supabase läuft nicht (npx supabase start).');
writeFileSync(
  new URL('../.env.online-e2e.local', import.meta.url),
  `VITE_SUPABASE_URL=${env.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${env.PUBLISHABLE_KEY}\n`,
);
writeFileSync(new URL('../tests/e2e/.supabase-local.json', import.meta.url), JSON.stringify({ url: env.API_URL, secret: env.SECRET_KEY ?? env.SERVICE_ROLE_KEY, mailpit: env.MAILPIT_URL ?? env.INBUCKET_URL }, null, 2));
console.log('Lokale Online-E2E-Konfiguration geschrieben.');
