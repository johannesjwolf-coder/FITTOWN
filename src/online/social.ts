/**
 * Social-Dienste: Freundesliste & Präsenz, Live-Benachrichtigungen, Einladungen, Events, gemeinsame Aktivitäten.
 * Netzwerksparsam: Realtime für Benachrichtigungen, sonst gemächliches Polling nur solange online.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { getSupabase } from './client';
import { MP_CONFIG } from './config';
import * as api from './api';
import { onOnlineReady, refreshCounters } from './auth';
import { errorMessage } from './errors';
import { roomClient } from './multiplayer/roomClient';
import type { ActivityKind, GameNotification, Invitation, SharedActivity, UUID } from './types';
import { radar } from '../game/world/radar';
import { useGameStore } from '../stores/gameStore';
import { setWorldUnlocks } from '../game/systems/MapBuilder';

const os = () => useOnlineStore.getState();
const ui = () => useUiStore.getState();

let notifChannel: RealtimeChannel | null = null;
const timers: ReturnType<typeof setInterval>[] = [];

export async function refreshSocial(): Promise<void> {
  if (os().status !== 'ready') return;
  try {
    os().set({ social: await api.getSocial() });
  } catch (e) {
    os().set({ lastError: errorMessage(e) });
  }
}

export async function refreshNotifications(): Promise<void> {
  if (os().status !== 'ready') return;
  try {
    const list = await api.getNotifications(40);
    os().set({ notifications: list, unread: list.filter((n) => !n.read_at).length });
  } catch {
    /* später erneut */
  }
}

export async function markAllRead(): Promise<void> {
  try {
    await api.markNotificationsRead(null);
    const now = new Date().toISOString();
    os().set({ notifications: os().notifications.map((n) => ({ ...n, read_at: n.read_at ?? now })), unread: 0 });
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

/** Abgeschlossene Community-Ziele verändern die Welt dauerhaft (für alle Spieler). */
export async function refreshCommunityUnlocks(): Promise<void> {
  if (os().status !== 'ready') return;
  try {
    const goals = await api.getCommunityGoals();
    const keys = goals.filter((g) => g.completed_at && g.unlock_key).map((g) => g.unlock_key as string);
    const before = localStorage.getItem('fittown.worldUnlocks') ?? '[]';
    const next = JSON.stringify([...new Set(keys)].sort());
    setWorldUnlocks(keys);
    try {
      localStorage.setItem('fittown.worldUnlocks', next);
    } catch {
      /* optional */
    }
    if (before !== next && keys.length) ui().toast('Die Community hat ein Ziel erreicht – die Stadt hat sich verändert!', 'success', 'community');
  } catch {
    /* später erneut */
  }
}

export async function refreshEvents(): Promise<void> {
  if (os().status !== 'ready') return;
  try {
    const events = await api.getEvents(14);
    os().set({ events });
    radar.clearKind('event');
    const now = Date.now();
    for (const ev of events)
      if (new Date(ev.starts_at).getTime() <= now && new Date(ev.ends_at).getTime() >= now)
        radar.set({ id: `ev_${ev.id}`, kind: 'event', mapId: ev.location.map, x: (ev.location.x + 0.5) * 32, y: (ev.location.y + 0.5) * 32, label: ev.name });
  } catch {
    /* später erneut */
  }
}

function notificationText(n: GameNotification): string {
  const from = n.payload.from?.display_name ?? 'Jemand';
  switch (n.kind) {
    case 'friend_request':
      return `${from} möchte mit dir befreundet sein.`;
    case 'friend_accepted':
      return `${from} hat deine Freundschaftsanfrage angenommen.`;
    case 'invitation':
      return `${from} lädt dich ein.`;
    case 'club_invitation':
      return `${from} lädt dich in einen Club ein.`;
    case 'challenge':
      return `${from} fordert dich heraus!`;
    default:
      return n.payload.text ?? 'Neue Benachrichtigung';
  }
}

function onNotification(n: GameNotification) {
  os().set({ notifications: [n, ...os().notifications].slice(0, 60), unread: os().unread + 1 });
  ui().toast(notificationText(n), n.kind === 'friend_request' || n.kind === 'invitation' ? 'quest' : 'info', 'bell');
  if (n.kind === 'friend_request' || n.kind === 'friend_accepted') void refreshSocial();
  if (n.kind === 'friend_accepted') void refreshCounters();
}

async function subscribeNotifications() {
  const user = os().user;
  if (!user) return;
  const sb = await getSupabase();
  if (notifChannel) await sb.removeChannel(notifChannel);
  notifChannel = sb
    .channel(`notifications:${user.id}`, { config: { private: true } })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, (payload) => {
      // Die Zeile enthält nur Rohdaten → vollständige Liste (mit Spieler-Infos) nachladen, Toast sofort zeigen.
      const row = payload.new as GameNotification;
      onNotification({ ...row, payload: row.payload ?? {} });
      void refreshNotifications();
    })
    .subscribe();
}

async function teardown() {
  for (const t of timers.splice(0)) clearInterval(t);
  const sb = await getSupabase().catch(() => null);
  if (sb && notifChannel) await sb.removeChannel(notifChannel).catch(() => undefined);
  notifChannel = null;
}

// ───────────── Einladungen ─────────────

export async function acceptInvitation(invitationId: UUID): Promise<void> {
  try {
    const r = await api.respondInvitation(invitationId, true);
    const payload = r.payload as { room_id?: UUID; activity_id?: UUID; club_id?: UUID; challenge_id?: UUID };
    if (r.kind === 'join_world' && payload.room_id) {
      await roomClient.start({ room: payload.room_id });
      ui().toast('Du bist der Welt deines Freundes beigetreten.', 'success', 'globe');
    } else if ((r.kind === 'training' || r.kind === 'jogging' || r.kind === 'race') && payload.activity_id) {
      await joinActivity(payload.activity_id);
    } else if (r.kind === 'club') {
      ui().toast('Willkommen im Club!', 'success', 'club');
      void refreshCounters();
    } else if (r.kind === 'challenge') {
      ui().toast('Challenge angenommen – viel Erfolg!', 'success', 'medal');
    }
    void refreshNotifications();
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

export async function declineInvitation(invitationId: UUID): Promise<void> {
  try {
    await api.respondInvitation(invitationId, false);
    void refreshNotifications();
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

/** Der Welt (Instanz) eines Freundes beitreten. */
export async function joinFriendWorld(friendId: UUID): Promise<void> {
  try {
    await roomClient.stop();
    await roomClient.start({ friend: friendId });
    ui().toast('Du bist jetzt in derselben Welt wie dein Freund.', 'success', 'globe');
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

export async function inviteToWorld(friendId: UUID): Promise<void> {
  const room = os().room;
  if (!room) {
    ui().toast('Du bist gerade in keiner Online-Welt.', 'error');
    return;
  }
  try {
    await api.sendInvitation(friendId, 'join_world', { room_id: room.roomId });
    ui().toast('Einladung gesendet.', 'success', 'friend_add');
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

// ───────────── Gemeinsame Aktivitäten ─────────────

let activityPoll: ReturnType<typeof setInterval> | null = null;

async function pollActivity() {
  const a = os().activity;
  if (!a) return;
  try {
    const fresh = await api.getActivity(a.id);
    os().set({ activity: fresh });
    if (fresh.status === 'finished' || fresh.status === 'cancelled') stopActivityPoll();
  } catch {
    /* später erneut */
  }
}

function startActivityPoll() {
  if (activityPoll) return;
  activityPoll = setInterval(() => void pollActivity(), 5000);
}

function stopActivityPoll() {
  if (activityPoll) clearInterval(activityPoll);
  activityPoll = null;
}

export async function createActivity(kind: ActivityKind, params: SharedActivity['params']): Promise<SharedActivity | null> {
  try {
    const a = await api.createActivity(kind, params);
    os().set({ activity: a });
    startActivityPoll();
    roomClient.notifyActivityChanged();
    return a;
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
    return null;
  }
}

export async function joinActivity(activityId: UUID): Promise<void> {
  try {
    const a = await api.joinActivity(activityId);
    os().set({ activity: a });
    startActivityPoll();
    roomClient.notifyActivityChanged();
    ui().openPanel({ id: 'activity', activityId });
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

export async function startActivity(): Promise<void> {
  const a = os().activity;
  if (!a) return;
  try {
    os().set({ activity: await api.startActivity(a.id) });
    roomClient.notifyActivityChanged();
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

export async function leaveActivity(): Promise<void> {
  const a = os().activity;
  if (!a) return;
  try {
    await api.leaveActivity(a.id);
  } catch {
    /* trotzdem lokal verlassen */
  }
  os().set({ activity: null });
  stopActivityPoll();
  roomClient.notifyActivityChanged();
}

export async function claimActivityReward(): Promise<void> {
  const a = os().activity;
  if (!a) return;
  try {
    const r = await api.claimActivityReward(a.id);
    useGameStore.getState().applyLocalReward(r.reward, `activity:${a.id}`, 'Team-Belohnung erhalten!');
    void pollActivity();
    void refreshCounters();
  } catch (e) {
    ui().toast(errorMessage(e), 'error');
  }
}

/** Wird ausgelöst, wenn ein Mitspieler im Raum die Aktivität ändert oder ein Ergebnis gewertet wurde. */
if (typeof window !== 'undefined') window.addEventListener('fittown:activity-update', () => void pollActivity());

export function pendingInvitationFromNotification(n: GameNotification): Invitation | null {
  if (!n.payload.invitation_id) return null;
  return {
    id: n.payload.invitation_id,
    kind: (n.payload.kind as Invitation['kind']) ?? 'join_world',
    from: n.payload.from!,
    payload: n.payload,
    status: 'pending',
    created_at: n.created_at,
    expires_at: n.created_at,
  };
}

let installed = false;
export function installSocial() {
  if (installed) return;
  installed = true;
  // Zuletzt bekannte Welt-Freischaltungen auch offline anzeigen
  try {
    const cached = JSON.parse(localStorage.getItem('fittown.worldUnlocks') ?? '[]');
    if (Array.isArray(cached)) setWorldUnlocks(cached.filter((k): k is string => typeof k === 'string'));
  } catch {
    /* ignorieren */
  }
  onOnlineReady((ready) => {
    if (!ready) {
      void teardown();
      stopActivityPoll();
      return;
    }
    void subscribeNotifications();
    void refreshSocial();
    void refreshNotifications();
    void refreshEvents();
    void refreshCommunityUnlocks();
    timers.push(setInterval(() => void refreshNotifications(), MP_CONFIG.notificationPollSec * 1000));
    timers.push(setInterval(() => void refreshCommunityUnlocks(), 10 * 60_000));
    timers.push(setInterval(() => void refreshSocial(), 60_000));
    timers.push(setInterval(() => void refreshEvents(), 5 * 60_000));
  });
}
