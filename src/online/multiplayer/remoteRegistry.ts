/**
 * Nicht-reaktiver Puffer für andere Spieler: Positions-Snapshots für die Interpolation und Emote-Ereignisse.
 * Wird von RoomClient beschrieben und von Phaser (RemotePlayersLayer) gelesen.
 */
import type { MapId } from '../../types/game';
import type { PosMessage, PresenceState, UUID } from '../types';

export interface Snapshot {
  /** lokale Empfangszeit (performance.now) */
  t: number;
  x: number;
  y: number;
  f: PosMessage['f'];
  a: PosMessage['a'];
}

export interface RemoteEntry {
  uid: UUID;
  presence: PresenceState;
  map: MapId;
  snapshots: Snapshot[];
  lastSeen: number;
}

export interface EmoteEvent {
  uid: UUID;
  emote: string;
  quick?: number;
  at: number;
}

class RemoteRegistry {
  readonly players = new Map<UUID, RemoteEntry>();
  emotes: EmoteEvent[] = [];
  version = 0;

  upsertPresence(p: PresenceState) {
    const cur = this.players.get(p.uid);
    if (cur) {
      cur.presence = p;
      if (cur.map !== p.map) {
        cur.map = p.map;
        cur.snapshots = [];
      }
    } else this.players.set(p.uid, { uid: p.uid, presence: p, map: p.map, snapshots: [], lastSeen: performance.now() });
    this.version++;
  }

  removeMissing(present: Set<UUID>) {
    let changed = false;
    for (const uid of this.players.keys())
      if (!present.has(uid)) {
        this.players.delete(uid);
        changed = true;
      }
    if (changed) this.version++;
  }

  pushPos(m: PosMessage, map: MapId) {
    const e = this.players.get(m.u);
    if (!e) return;
    const now = performance.now();
    e.lastSeen = now;
    if (e.map !== map) {
      e.map = map;
      e.snapshots = [];
    }
    const snaps = e.snapshots;
    snaps.push({ t: now, x: m.x, y: m.y, f: m.f, a: m.a });
    if (snaps.length > 20) snaps.splice(0, snaps.length - 20);
  }

  pushEmote(ev: EmoteEvent) {
    this.emotes.push(ev);
    if (this.emotes.length > 30) this.emotes.splice(0, this.emotes.length - 30);
  }

  /** Emotes seit `since` (performance.now) */
  emotesSince(since: number): EmoteEvent[] {
    return this.emotes.filter((e) => e.at > since);
  }

  clear() {
    this.players.clear();
    this.emotes = [];
    this.version++;
  }
}

export const remoteRegistry = new RemoteRegistry();

/**
 * Interpolierte Position eines Spielers zur Renderzeit `renderT`.
 * Gibt null zurück, wenn noch keine Position bekannt ist.
 */
export function interpolate(snaps: Snapshot[], renderT: number): Snapshot | null {
  if (!snaps.length) return null;
  if (renderT <= snaps[0].t) return snaps[0];
  for (let i = snaps.length - 1; i >= 0; i--) {
    const a = snaps[i];
    if (a.t <= renderT) {
      const b = snaps[i + 1];
      if (!b) return a; // keine neueren Daten: Position halten (keine wilde Extrapolation)
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist > 96) return b; // Teleport/Kartenwechsel → springen
      const k = (renderT - a.t) / Math.max(1, b.t - a.t);
      return { t: renderT, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, f: b.f, a: b.a };
    }
  }
  return snaps[0];
}
