/**
 * Multiplayer-Raum: Instanzzuweisung (join_world), Presence (wer ist da), Positions-Broadcast pro Karte,
 * Emotes, Heartbeat und robuste Wiederverbindung. Netzwerkbudget bewusst klein (siehe MP_CONFIG).
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabase } from '../client';
import { MP_CONFIG } from '../config';
import * as api from '../api';
import { errorMessage } from '../errors';
import { useOnlineStore } from '../../stores/onlineStore';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import type { Facing, MapId } from '../../types/game';
import type { EmoteMessage, PlayerStatus, PosMessage, PresenceState, UUID } from '../types';
import { remoteRegistry } from './remoteRegistry';
import { careerTier } from '../../systems/career';
import { onlineHooks } from '../hooks';

const FACING: Facing[] = ['down', 'left', 'right', 'up'];
const os = () => useOnlineStore.getState();

export interface LocalPose {
  mapId: MapId;
  x: number;
  y: number;
  facing: Facing;
  anim: PosMessage['a'];
}

class RoomClient {
  private roomChannel: RealtimeChannel | null = null;
  private mapChannel: RealtimeChannel | null = null;
  private mapId: MapId | null = null;
  private running = false;
  private joining = false;
  private backoff = 1000;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastSent: { x: number; y: number; f: number; a: string; t: number } | null = null;
  private activity: string | null = null;
  private hidden = false;
  private presenceTimer: ReturnType<typeof setTimeout> | null = null;

  /** Startet Multiplayer (idempotent). Optional einem Freund folgen. */
  async start(opts: { friend?: UUID; room?: UUID } = {}): Promise<void> {
    if (this.joining) return;
    if (os().status !== 'ready' || !os().multiplayerEnabled) return;
    this.running = true;
    this.joining = true;
    os().set({ connection: os().room ? 'reconnecting' : 'connecting' });
    try {
      const join = await api.joinWorld(opts);
      const prevRoom = os().room?.roomId;
      if (prevRoom && prevRoom !== join.room_id) await this.leaveChannels();
      os().set({ room: { roomId: join.room_id, instanceNo: join.instance_no, capacity: join.capacity } });
      await this.subscribeRoom(join.room_id);
      if (this.mapId) await this.subscribeMap(join.room_id, this.mapId);
      this.startHeartbeat();
      this.backoff = 1000;
    } catch (e) {
      os().set({ connection: 'reconnecting', lastError: errorMessage(e) });
      this.scheduleRetry();
    } finally {
      this.joining = false;
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.retryTimer = null;
    this.heartbeatTimer = null;
    await this.leaveChannels();
    if (os().room) void api.leaveWorld().catch(() => undefined);
    remoteRegistry.clear();
    os().set({ room: null, players: {}, connection: 'offline' });
  }

  get isRunning() {
    return this.running;
  }

  private scheduleRetry() {
    if (!this.running || this.retryTimer) return;
    const wait = this.backoff + Math.random() * 400;
    this.backoff = Math.min(MP_CONFIG.maxBackoffMs, this.backoff * 2);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.running) void this.start();
    }, wait);
  }

  private async leaveChannels() {
    const sb = await getSupabase().catch(() => null);
    const chans = [this.roomChannel, this.mapChannel];
    this.roomChannel = null;
    this.mapChannel = null;
    if (sb) for (const c of chans) if (c) await sb.removeChannel(c).catch(() => undefined);
  }

  private presencePayload(): PresenceState | null {
    const g = useGameStore.getState().game;
    const profile = os().profile;
    const user = os().user;
    if (!g || !profile || !user || !this.mapId) return null;
    return {
      uid: user.id,
      username: profile.username,
      name: profile.display_name,
      appearance: g.player.appearance,
      level: profile.level,
      tier: careerTier(g).id,
      title: g.selectedTitle,
      club_tag: profile.club_tag,
      prestige: g.career.prestige,
      map: this.mapId,
      status: this.status(),
      activity: this.activity,
      joined_at: Date.now(),
    };
  }

  private status(): PlayerStatus {
    const own = os().profile?.status;
    if (own === 'busy' || own === 'invisible') return own;
    if (this.activity?.startsWith('jog')) return 'jogging';
    if (this.mapId === 'gym') return 'gym';
    if (this.mapId === 'home') return 'home';
    return 'online';
  }

  private async subscribeRoom(roomId: UUID) {
    const sb = await getSupabase();
    if (this.roomChannel) await sb.removeChannel(this.roomChannel);
    const me = os().user!.id;
    const ch = sb.channel(`room:${roomId}`, { config: { private: true, presence: { key: me } } });
    ch.on('presence', { event: 'sync' }, () => this.syncPresence(ch))
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        const m = payload as EmoteMessage;
        if (m && typeof m.u === 'string' && typeof m.e === 'string') remoteRegistry.pushEmote({ uid: m.u, emote: m.e, quick: m.q, at: performance.now() });
      })
      .on('broadcast', { event: 'activity' }, () => {
        // Gemeinsame Aktivität hat sich geändert → Panel lädt neu (siehe activityService)
        window.dispatchEvent(new CustomEvent('fittown:activity-update'));
      });
    this.roomChannel = ch;
    await new Promise<void>((resolve) => {
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          os().set({ connection: 'online' });
          void this.trackPresence();
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (this.running && this.roomChannel === ch) {
            os().set({ connection: 'reconnecting' });
            this.scheduleRetry();
          }
          resolve();
        }
      });
    });
  }

  private async subscribeMap(roomId: UUID, mapId: MapId) {
    const sb = await getSupabase();
    if (this.mapChannel) await sb.removeChannel(this.mapChannel);
    const ch = sb.channel(`room:${roomId}:${mapId}`, { config: { private: true, broadcast: { self: false, ack: false } } });
    ch.on('broadcast', { event: 'pos' }, ({ payload }) => {
      const m = payload as PosMessage;
      if (m && typeof m.u === 'string' && Number.isFinite(m.x) && Number.isFinite(m.y)) remoteRegistry.pushPos(m, mapId);
    });
    this.mapChannel = ch;
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') this.lastSent = null; // sofort eigene Position senden
    });
  }

  private syncPresence(ch: RealtimeChannel) {
    const me = os().user?.id;
    const state = ch.presenceState<PresenceState>();
    const present = new Set<UUID>();
    const players: Record<UUID, PresenceState> = {};
    for (const [key, metas] of Object.entries(state)) {
      if (key === me) continue;
      const p = metas[metas.length - 1];
      if (!p || typeof p.uid !== 'string') continue;
      present.add(p.uid);
      players[p.uid] = p;
      remoteRegistry.upsertPresence(p);
    }
    remoteRegistry.removeMissing(present);
    os().set({ players });
  }

  private async trackPresence() {
    const p = this.presencePayload();
    if (!p || !this.roomChannel) return;
    if (p.status === 'invisible') {
      await this.roomChannel.untrack().catch(() => undefined);
      return;
    }
    await this.roomChannel.track(p).catch(() => undefined);
  }

  /** Presence gedrosselt aktualisieren (Outfit, Titel, Karte, Aktivität). */
  refreshPresence() {
    if (this.presenceTimer) return;
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = null;
      void this.trackPresence();
    }, 1500);
  }

  /** Kartenwechsel: neuen Positionskanal abonnieren. */
  async setMap(mapId: MapId) {
    if (this.mapId === mapId) return;
    this.mapId = mapId;
    this.lastSent = null;
    const room = os().room;
    if (this.running && room) {
      await this.subscribeMap(room.roomId, mapId);
      this.refreshPresence();
    }
  }

  setActivity(activity: string | null) {
    if (this.activity === activity) return;
    this.activity = activity;
    this.refreshPresence();
  }

  setHidden(hidden: boolean) {
    this.hidden = hidden;
    if (!hidden) {
      this.lastSent = null;
      if (this.running && os().connection !== 'online') void this.start();
    }
  }

  /** Vom Spiel-Loop aufgerufen (jeden Frame) – sendet gedrosselt. */
  reportLocal(pose: LocalPose) {
    if (!this.running || this.hidden || !this.mapChannel || os().connection !== 'online') return;
    if (this.mapId !== pose.mapId) {
      void this.setMap(pose.mapId);
      return;
    }
    if (os().profile?.status === 'invisible') return;
    const now = performance.now();
    const f = FACING.indexOf(pose.facing);
    const last = this.lastSent;
    const sameMapPlayers = [...remoteRegistry.players.values()].filter((p) => p.map === pose.mapId).length;
    if (sameMapPlayers === 0 && last && now - last.t < MP_CONFIG.idleKeepaliveSec * 1000) return; // niemand da → sparen
    const hz = Math.max(MP_CONFIG.minSendHz, MP_CONFIG.sendHz - Math.floor(sameMapPlayers / 4));
    const moved = !last || Math.abs(last.x - pose.x) > 1 || Math.abs(last.y - pose.y) > 1 || last.f !== f || last.a !== pose.anim;
    if (last && !moved && now - last.t < MP_CONFIG.idleKeepaliveSec * 1000) return;
    if (last && now - last.t < 1000 / hz) return;
    const msg: PosMessage = { u: os().user!.id, x: Math.round(pose.x), y: Math.round(pose.y), f: (f < 0 ? 0 : f) as PosMessage['f'], a: pose.anim, t: Date.now() };
    this.lastSent = { x: msg.x, y: msg.y, f: msg.f, a: msg.a, t: now };
    void this.mapChannel.send({ type: 'broadcast', event: 'pos', payload: msg }).catch(() => undefined);
  }

  sendEmote(emote: string, quick?: number) {
    if (!this.running || !this.roomChannel || os().connection !== 'online') return;
    const msg: EmoteMessage = { u: os().user!.id, e: emote, ...(quick !== undefined ? { q: quick } : {}) };
    void this.roomChannel.send({ type: 'broadcast', event: 'emote', payload: msg }).catch(() => undefined);
  }

  notifyActivityChanged() {
    if (this.roomChannel) void this.roomChannel.send({ type: 'broadcast', event: 'activity', payload: { u: os().user?.id } }).catch(() => undefined);
  }

  private startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    const beat = async () => {
      const room = os().room;
      if (!room || !this.mapId || this.hidden) return;
      try {
        await api.worldHeartbeat(room.roomId, this.mapId, this.status(), this.activity);
      } catch (e) {
        const msg = errorMessage(e);
        if (/not_found|session|room/i.test(msg)) void this.start();
      }
    };
    void beat();
    this.heartbeatTimer = setInterval(() => void beat(), MP_CONFIG.heartbeatSec * 1000);
  }
}

export const roomClient = new RoomClient();

/** Verbindet Multiplayer mit Spielbildschirm, Online-Status und Sichtbarkeit (einmalig aufrufen). */
export function installMultiplayer() {
  const sync = () => {
    const ui = useUiStore.getState();
    const o = os();
    const want = ui.screen === 'game' && o.status === 'ready' && o.multiplayerEnabled && Boolean(useGameStore.getState().game);
    if (want && !roomClient.isRunning) void roomClient.start();
    if (!want && roomClient.isRunning) void roomClient.stop();
  };
  useUiStore.subscribe((s) => s.screen, sync);
  useOnlineStore.subscribe((s) => [s.status, s.multiplayerEnabled] as const, sync, { equalityFn: (a, b) => a[0] === b[0] && a[1] === b[1] });
  useGameStore.subscribe(
    (s) => s.game?.player.appearance,
    () => roomClient.refreshPresence(),
  );
  useGameStore.subscribe(
    (s) => s.game?.selectedTitle,
    () => roomClient.refreshPresence(),
  );
  onlineHooks.on('emote', ({ emoteId, quick }) => roomClient.sendEmote(emoteId, quick));
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => roomClient.setHidden(document.visibilityState === 'hidden'));
  if (typeof window !== 'undefined') window.addEventListener('online', () => roomClient.isRunning && void roomClient.start());
  sync();
}
