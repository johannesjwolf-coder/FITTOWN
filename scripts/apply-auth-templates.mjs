/**
 * Überträgt die deutschen Auth-Mail-Vorlagen (supabase/templates/*.html, Betreffzeilen aus supabase/config.jsonc)
 * per Management API auf ein Supabase-Projekt.
 *
 *   SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/apply-auth-templates.mjs
 *
 * Der Access Token ist ein persönlicher Supabase-Token (niemals einchecken, niemals ins Frontend).
 */
import { readFileSync } from 'node:fs';

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
if (!token || !ref) {
  console.error('SUPABASE_ACCESS_TOKEN und SUPABASE_PROJECT_REF setzen.');
  process.exit(1);
}
const root = new URL('../', import.meta.url);
// JSONC → JSON: nur ganze Kommentarzeilen und Trailing Commas entfernen (reicht für config.jsonc)
const jsonc = readFileSync(new URL('supabase/config.jsonc', root), 'utf-8')
  .split('\n')
  .filter((l) => !/^\s*\/\//.test(l))
  .join('\n')
  .replace(/,(\s*[}\]])/g, '$1');
const templates = JSON.parse(jsonc).auth.email.template;
const body = {};
for (const [kind, t] of Object.entries(templates)) {
  body[`mailer_subjects_${kind}`] = t.subject;
  body[`mailer_templates_${kind}_content`] = readFileSync(new URL(t.content_path.replace(/^\.\/supabase\//, 'supabase/'), root), 'utf-8');
}
const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: 'PATCH',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
if (!res.ok) {
  console.error(`Fehler ${res.status}: ${await res.text()}`);
  process.exit(1);
}
console.log(`Vorlagen übertragen: ${Object.keys(templates).join(', ')}`);
