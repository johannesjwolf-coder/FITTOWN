/**
 * Accounts: Registrierung, Anmeldung, E-Mail-Bestätigung, Passwort-Reset, Sitzungswiederherstellung, Löschen.
 * Der Gastmodus bleibt vollständig spielbar – Online ist optional.
 */
import type { Session } from '@supabase/supabase-js';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { useGameStore } from '../stores/gameStore';
import { DEFAULT_APPEARANCE } from '../data/appearance';
import { isOnlineConfigured } from './config';
import { getSupabase } from './client';
import * as api from './api';
import { errorMessage } from './errors';
import { setOnlineCounters } from './hooks';
import type { Appearance } from '../types/game';

const os = () => useOnlineStore.getState();
const toast = (text: string, kind: Parameters<ReturnType<typeof useUiStore.getState>['toast']>[1] = 'info', icon?: string) => useUiStore.getState().toast(text, kind, icon);

/** Redirect-Ziel für E-Mail-Links (funktioniert lokal und auf Netlify). */
export function authRedirectUrl(extra = ''): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}${extra}`;
}

let initialized = false;
const listeners: ((ready: boolean) => void)[] = [];

/** Wird aufgerufen, wenn der Online-Status "ready" erreicht oder verliert (für Multiplayer/Cloud-Sync). */
export function onOnlineReady(fn: (ready: boolean) => void): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

function setUserFromSession(session: Session | null) {
  const u = session?.user;
  os().set({ user: u ? { id: u.id, email: u.email ?? null, emailConfirmed: Boolean(u.email_confirmed_at) } : null });
}

export async function initOnline(): Promise<void> {
  if (initialized) return;
  initialized = true;
  if (!isOnlineConfigured()) {
    os().set({ status: 'disabled' });
    return;
  }
  os().set({ status: 'loading' });
  try {
    const sb = await getSupabase();
    sb.auth.onAuthStateChange((event, session) => {
      setUserFromSession(session);
      if (event === 'PASSWORD_RECOVERY') {
        os().set({ recoveryMode: true });
        useUiStore.getState().openPanel({ id: 'account', tab: 'reset' });
      }
      if (event === 'SIGNED_OUT') {
        setReady(false);
        os().set({ status: 'signed_out', account: null, profile: null, social: null, notifications: [], unread: 0 });
      }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // Nicht im Callback awaiten (Supabase-Empfehlung) – asynchron nachladen.
        setTimeout(() => void refreshAccount(), 0);
      }
    });
    const { data } = await sb.auth.getSession();
    setUserFromSession(data.session);
    if (data.session) await refreshAccount();
    else os().set({ status: 'signed_out' });
  } catch (e) {
    os().set({ status: 'error', lastError: errorMessage(e) });
  }
}

let readyState = false;
function setReady(ready: boolean) {
  if (readyState === ready) return;
  readyState = ready;
  for (const l of [...listeners]) l(ready);
}

export async function refreshAccount(): Promise<void> {
  try {
    const user = os().user;
    if (!user) {
      os().set({ status: 'signed_out' });
      setReady(false);
      return;
    }
    if (!user.emailConfirmed) {
      os().set({ status: 'needs_verification' });
      return;
    }
    const account = await api.getMyAccount();
    if (account.needs_username || !account.profile) {
      os().set({ status: 'needs_username', account, profile: null });
      setReady(false);
      return;
    }
    os().set({ status: 'ready', account, profile: account.profile, unread: account.unread_notifications, lastError: null });
    setReady(true);
    void refreshCounters();
  } catch (e) {
    os().set({ status: 'error', lastError: errorMessage(e) });
    setReady(false);
  }
}

export async function refreshCounters(): Promise<void> {
  try {
    const counters = await api.getOnlineCounters();
    setOnlineCounters(counters);
    useGameStore.getState().refreshProgress();
  } catch {
    /* nicht kritisch */
  }
}

export async function signUp(email: string, password: string): Promise<{ ok: boolean; message: string }> {
  try {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: authRedirectUrl() } });
    if (error) return { ok: false, message: errorMessage(error) };
    setUserFromSession(data.session);
    if (!data.session) {
      os().set({ status: 'needs_verification', user: data.user ? { id: data.user.id, email: data.user.email ?? email, emailConfirmed: false } : null });
      return { ok: true, message: 'Fast geschafft! Wir haben dir eine E-Mail geschickt. Bitte bestätige deine Adresse über den Link.' };
    }
    await refreshAccount();
    return { ok: true, message: 'Konto erstellt!' };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function signIn(email: string, password: string): Promise<{ ok: boolean; message: string }> {
  try {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, message: errorMessage(error) };
    setUserFromSession(data.session);
    await refreshAccount();
    return { ok: true, message: 'Willkommen zurück!' };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function resendVerification(email: string): Promise<{ ok: boolean; message: string }> {
  try {
    const sb = await getSupabase();
    const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: authRedirectUrl() } });
    if (error) return { ok: false, message: errorMessage(error) };
    return { ok: true, message: 'Bestätigungs-E-Mail erneut gesendet.' };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function requestPasswordReset(email: string): Promise<{ ok: boolean; message: string }> {
  try {
    const sb = await getSupabase();
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: authRedirectUrl() });
    if (error) return { ok: false, message: errorMessage(error) };
    return { ok: true, message: 'Falls ein Konto existiert, ist eine E-Mail mit einem Link zum Zurücksetzen unterwegs.' };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function updatePassword(password: string): Promise<{ ok: boolean; message: string }> {
  try {
    const sb = await getSupabase();
    const { error } = await sb.auth.updateUser({ password });
    if (error) return { ok: false, message: errorMessage(error) };
    os().set({ recoveryMode: false });
    return { ok: true, message: 'Passwort geändert.' };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function signOut(): Promise<void> {
  try {
    setReady(false);
    const sb = await getSupabase();
    await sb.auth.signOut({ scope: 'local' });
  } catch {
    /* lokal trotzdem abmelden */
  }
  setOnlineCounters(null);
  os().set({ status: 'signed_out', user: null, account: null, profile: null, social: null, notifications: [], unread: 0, players: {}, room: null, connection: 'offline' });
  toast('Abgemeldet. Du spielst jetzt im Gastmodus weiter.', 'info', 'logout');
}

export async function claimUsername(username: string, displayName: string): Promise<{ ok: boolean; message: string }> {
  try {
    const appearance: Appearance = useGameStore.getState().game?.player.appearance ?? DEFAULT_APPEARANCE;
    await api.claimUsername(username.trim(), displayName.trim() || username.trim(), appearance);
    await refreshAccount();
    return { ok: true, message: `Willkommen in FitTown Online, ${displayName || username}!` };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function deleteAccount(): Promise<{ ok: boolean; message: string }> {
  try {
    await api.deleteMyAccount();
    setReady(false);
    const sb = await getSupabase();
    await sb.auth.signOut({ scope: 'local' });
    setOnlineCounters(null);
    os().set({ status: 'signed_out', user: null, account: null, profile: null, social: null, notifications: [], unread: 0, players: {}, room: null, connection: 'offline' });
    return { ok: true, message: 'Dein Konto und alle Online-Daten wurden gelöscht. Dein lokaler Spielstand bleibt erhalten.' };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}
