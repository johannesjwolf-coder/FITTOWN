/**
 * Online-Zustand: Anmeldung, Profil, Verbindung, Raum, andere Spieler (Metadaten), Social, Benachrichtigungen.
 * Positionen anderer Spieler liegen NICHT hier (zu häufig) – siehe src/online/multiplayer/remoteRegistry.ts.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { EventInstance, GameNotification, MyAccount, PresenceState, Profile, SharedActivity, SocialOverview, UUID } from '../online/types';

export type OnlineStatus = 'disabled' | 'signed_out' | 'loading' | 'needs_verification' | 'needs_username' | 'ready' | 'error';
export type ConnectionState = 'offline' | 'connecting' | 'online' | 'reconnecting';

export interface AuthUser {
  id: UUID;
  email: string | null;
  emailConfirmed: boolean;
}

export interface CloudConflict {
  localSavedAt: string | null;
  cloudSavedAt: string;
  localSummary: string;
  cloudSummary: string;
}

interface OnlineState {
  status: OnlineStatus;
  user: AuthUser | null;
  account: MyAccount | null;
  profile: Profile | null;
  /** Passwort-Reset-Link wurde geöffnet → neues Passwort setzen. */
  recoveryMode: boolean;
  /** Spieler hat Multiplayer in diesem Spiel aktiviert (Präsenz in der Welt). */
  multiplayerEnabled: boolean;
  connection: ConnectionState;
  room: { roomId: UUID; instanceNo: number; capacity: number } | null;
  /** Andere Spieler im Raum (Presence-Metadaten). */
  players: Record<UUID, PresenceState>;
  social: SocialOverview | null;
  notifications: GameNotification[];
  unread: number;
  cloud: { lastSyncAt: number | null; syncing: boolean; error: string | null; conflict: CloudConflict | null };
  /** Aktuell beigetretene gemeinsame Aktivität. */
  activity: SharedActivity | null;
  /** Kommende/aktive Events (für Weltkarte, Minimap, Zuordnung von Ergebnissen). */
  events: EventInstance[];
  /** Letzte verifizierte Rückmeldung des Servers (für dezente Anzeige im Trainingspanel). */
  lastVerified: { verified: boolean; xp: number; seasonPoints: number; reason: string | null; at: number } | null;
  lastError: string | null;

  set: (patch: Partial<Omit<OnlineState, 'set'>>) => void;
}

export const useOnlineStore = create<OnlineState>()(
  subscribeWithSelector((set) => ({
    status: 'disabled',
    user: null,
    account: null,
    profile: null,
    recoveryMode: false,
    multiplayerEnabled: true,
    connection: 'offline',
    room: null,
    players: {},
    social: null,
    notifications: [],
    unread: 0,
    cloud: { lastSyncAt: null, syncing: false, error: null, conflict: null },
    activity: null,
    events: [],
    lastVerified: null,
    lastError: null,
    set: (patch) => set(patch),
  })),
);

export const isOnlineReady = () => useOnlineStore.getState().status === 'ready';
export const myUserId = () => useOnlineStore.getState().user?.id ?? null;

export function isFriend(userId: UUID): boolean {
  return Boolean(useOnlineStore.getState().social?.friends.some((f) => f.id === userId));
}
