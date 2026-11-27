/**
 * Online-Konfiguration aus öffentlichen Vite-Umgebungsvariablen.
 * Nur die PUBLIC Projekt-URL und der Publishable/Anon-Key gehören ins Frontend – niemals Service-Role/Secret-Keys.
 */
export const ONLINE_CONFIG = {
  url: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '',
  key: ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim(),
};

export function isOnlineConfigured(): boolean {
  return Boolean(ONLINE_CONFIG.url && ONLINE_CONFIG.key);
}

/** Multiplayer-Parameter (Netzwerkbudget bewusst klein halten). */
export const MP_CONFIG = {
  /** Positions-Updates pro Sekunde während der Bewegung. */
  sendHz: 6,
  /** Bei vielen Spielern auf derselben Karte wird gedrosselt. */
  minSendHz: 3,
  /** Keepalive-Position im Stillstand (Sekunden). */
  idleKeepaliveSec: 6,
  /** Interpolations-Verzögerung für andere Spieler (ms). */
  interpolationDelayMs: 160,
  /** Heartbeat an den Server (Raumbelegung, Freundesstatus). */
  heartbeatSec: 30,
  /** Maximale Wiederverbindungs-Wartezeit (ms). */
  maxBackoffMs: 30_000,
  /** Spieler gelten nach so vielen Sekunden ohne Lebenszeichen als weg. */
  staleSec: 20,
  /** Benachrichtigungen pollen (zusätzlich zu Realtime), Sekunden. */
  notificationPollSec: 60,
};
