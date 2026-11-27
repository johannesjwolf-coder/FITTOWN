/**
 * Hilfen für Backend-Tests gegen den lokalen Supabase-Stack.
 * Schlüssel kommen aus Umgebungsvariablen oder `npx supabase status -o env` (lokale Demo-Schlüssel, keine Secrets).
 */
import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface Env {
  url: string;
  anonKey: string;
  serviceKey: string;
}

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  let url = process.env.SUPABASE_URL ?? '';
  let anonKey = process.env.SUPABASE_ANON_KEY ?? '';
  let serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !anonKey || !serviceKey) {
    const out = execSync('npx supabase status -o env', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
    const vars = Object.fromEntries(
      out
        .split('\n')
        .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l.trim()))
        .filter((m): m is RegExpExecArray => Boolean(m))
        .map((m) => [m[1], m[2]]),
    );
    url = url || vars.API_URL;
    anonKey = anonKey || vars.PUBLISHABLE_KEY || vars.ANON_KEY;
    serviceKey = serviceKey || vars.SERVICE_ROLE_KEY || vars.SECRET_KEY;
  }
  if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost')) {
    throw new Error('Backend-Tests laufen nur gegen den lokalen Supabase-Stack.');
  }
  cached = { url, anonKey, serviceKey };
  return cached;
}

export function admin(): SupabaseClient {
  const e = env();
  return createClient(e.url, e.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function anon(): SupabaseClient {
  const e = env();
  return createClient(e.url, e.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const APPEARANCE = {
  bodyType: 'regular',
  skinTone: 'skin2',
  hairStyle: 'short',
  hairColor: 'darkbrown',
  top: 'tshirt',
  topColor: 'white',
  bottom: 'joggers',
  bottomColor: 'navy',
  shoes: 'sneakers',
  shoesColor: 'charcoal',
  accessory: 'none',
  accessoryColor: 'red',
};

export interface TestUser {
  id: string;
  email: string;
  client: SupabaseClient;
  username: string;
}

let counter = 0;
const runId = Math.random().toString(36).slice(2, 7);

export function uniqueName(prefix: string): string {
  counter++;
  return `${prefix}${runId}${counter}`.slice(0, 16);
}

export async function createUser(prefix = 'u', opts: { profile?: boolean } = {}): Promise<TestUser> {
  const email = `${uniqueName(prefix)}@test.local`.toLowerCase();
  const password = 'Test-Passwort-123';
  const a = admin();
  const { data, error } = await a.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error('createUser: ' + error?.message);
  const e = env();
  const client = createClient(e.url, e.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signErr } = await client.auth.signInWithPassword({ email, password });
  if (signErr) throw new Error('signIn: ' + signErr.message);
  const username = uniqueName(prefix);
  const user: TestUser = { id: data.user.id, email, client, username };
  if (opts.profile !== false) await ok(client, 'claim_username', { p_username: username, p_display_name: 'Test ' + prefix, p_appearance: APPEARANCE });
  return user;
}

/** RPC erwartet Erfolg. */
export async function ok<T = any>(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn} failed: ${error.message}`);
  return data as T;
}

/** RPC erwartet Fehler, liefert die Fehlermeldung (Backend-Code). */
export async function fail(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<string> {
  const { data, error } = await client.rpc(fn, args);
  if (!error) throw new Error(`${fn} should have failed but returned ${JSON.stringify(data)}`);
  return error.message;
}

/** Setzt den Startzeitpunkt einer Session zurück (simuliert verstrichene Spielzeit). */
export async function backdate(sessionId: string, seconds: number): Promise<void> {
  const { error } = await admin()
    .from('game_sessions')
    .update({ started_at: new Date(Date.now() - seconds * 1000).toISOString() })
    .eq('id', sessionId);
  if (error) throw new Error('backdate: ' + error.message);
}

/** Startet + reicht einen Bankdrück-Satz ein (mit simulierter Dauer). */
export async function benchSet(u: TestUser, reps: number, opts: { loadIndex?: number; perfect?: number; params?: Record<string, unknown>; exercise?: string } = {}) {
  const start = await ok(u.client, 'start_session', {
    p_kind: 'training_set',
    p_params: { exercise_id: opts.exercise ?? 'bench_press', load_index: opts.loadIndex ?? 0, ...(opts.params ?? {}) },
  });
  await backdate(start.session_id, 40);
  return ok(u.client, 'submit_session', { p_session: start.session_id, p_result: { reps, perfect: opts.perfect ?? 0, misses: 8 - reps } });
}

export async function jogLap(u: TestUser, seconds: number, params: Record<string, unknown> = {}) {
  const start = await ok(u.client, 'start_session', { p_kind: 'jog_lap', p_params: params });
  await backdate(start.session_id, seconds + 1);
  return ok(u.client, 'submit_session', { p_session: start.session_id, p_result: { seconds } });
}

export async function makeFriends(a: TestUser, b: TestUser) {
  const r = await ok(a.client, 'send_friend_request', { p_to: b.id });
  await ok(b.client, 'respond_friend_request', { p_request: r.request_id, p_accept: true });
}

export async function setConfig(key: string, value: unknown) {
  const { error } = await admin().from('game_config').upsert({ key, value });
  if (error) throw new Error('setConfig: ' + error.message);
}
