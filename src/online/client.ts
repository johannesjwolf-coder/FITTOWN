/**
 * Lazy erzeugter Supabase-Client. Wird erst geladen, wenn Online-Funktionen gebraucht werden
 * (Gäste laden den Code nie).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isOnlineConfigured, ONLINE_CONFIG } from './config';

let clientPromise: Promise<SupabaseClient> | null = null;
let clientInstance: SupabaseClient | null = null;

export function getSupabase(): Promise<SupabaseClient> {
  if (!isOnlineConfigured()) return Promise.reject(new Error('Online-Funktionen sind nicht konfiguriert.'));
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      clientInstance = createClient(ONLINE_CONFIG.url, ONLINE_CONFIG.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'fittown.auth' },
        realtime: { params: { eventsPerSecond: 12 } },
      });
      return clientInstance;
    });
  }
  return clientPromise;
}

/** Synchroner Zugriff, falls bereits geladen (z. B. im Spiel-Loop). */
export function getSupabaseSync(): SupabaseClient | null {
  return clientInstance;
}
