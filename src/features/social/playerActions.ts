/**
 * Wiederverwendbare Aktionen gegenüber anderen Spielern (Freunde, Einladungen, Blockieren …).
 */
import * as api from '../../online/api';
import { errorMessage } from '../../online/errors';
import { createActivity, refreshSocial } from '../../online/social';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import type { ActivityKind } from '../../online/types';

const ui = () => useUiStore.getState();
const toastErr = (e: unknown) => ui().toast(errorMessage(e), 'error');

export async function addFriend(userId: string): Promise<boolean> {
  try {
    const r = await api.sendFriendRequest(userId);
    ui().toast(r.friendship ? 'Ihr seid jetzt befreundet!' : 'Freundschaftsanfrage gesendet.', 'success', 'friend_add');
    void refreshSocial();
    return true;
  } catch (e) {
    toastErr(e);
    return false;
  }
}

export async function respondRequest(requestId: string, accept: boolean): Promise<void> {
  try {
    await api.respondFriendRequest(requestId, accept);
    ui().toast(accept ? 'Freundschaft angenommen!' : 'Anfrage abgelehnt.', accept ? 'success' : 'info', 'friends');
    void refreshSocial();
  } catch (e) {
    toastErr(e);
  }
}

/** Nimmt die Anfrage eines bestimmten Spielers an (sucht die Anfrage-ID in der Social-Übersicht). */
export async function acceptRequestFrom(userId: string): Promise<void> {
  let req = useOnlineStore.getState().social?.incoming.find((r) => r.from.id === userId);
  if (!req) {
    await refreshSocial();
    req = useOnlineStore.getState().social?.incoming.find((r) => r.from.id === userId);
  }
  if (!req) {
    ui().toast('Anfrage nicht gefunden.', 'error');
    return;
  }
  await respondRequest(req.id, true);
}

export async function cancelRequest(requestId: string): Promise<void> {
  try {
    await api.cancelFriendRequest(requestId);
    void refreshSocial();
  } catch (e) {
    toastErr(e);
  }
}

export function removeFriendConfirm(userId: string, name: string) {
  ui().askConfirm({
    title: 'Freund entfernen?',
    text: `${name} wird aus deiner Freundesliste entfernt.`,
    confirmLabel: 'Entfernen',
    danger: true,
    onConfirm: async () => {
      try {
        await api.removeFriend(userId);
        void refreshSocial();
      } catch (e) {
        toastErr(e);
      }
    },
  });
}

export function blockConfirm(userId: string, name: string, after?: () => void) {
  ui().askConfirm({
    title: `${name} blockieren?`,
    text: 'Blockierte Spieler können dir keine Anfragen oder Einladungen mehr senden. Eine bestehende Freundschaft wird beendet. Du kannst das jederzeit rückgängig machen.',
    confirmLabel: 'Blockieren',
    danger: true,
    onConfirm: async () => {
      try {
        await api.blockPlayer(userId);
        ui().toast(`${name} wurde blockiert.`, 'info', 'block');
        void refreshSocial();
        after?.();
      } catch (e) {
        toastErr(e);
      }
    },
  });
}

export async function unblock(userId: string): Promise<void> {
  try {
    await api.unblockPlayer(userId);
    ui().toast('Blockierung aufgehoben.', 'success');
    void refreshSocial();
  } catch (e) {
    toastErr(e);
  }
}

/** Erstellt eine gemeinsame Aktivität und lädt den Spieler dazu ein. */
export async function inviteToActivity(userId: string, kind: ActivityKind, params: Record<string, unknown> = {}): Promise<void> {
  if (!useOnlineStore.getState().room) {
    ui().toast('Gemeinsame Aktivitäten gehen nur in einer Online-Welt (Multiplayer an).', 'error');
    return;
  }
  let activity = useOnlineStore.getState().activity;
  if (!activity || activity.kind !== kind || activity.status === 'finished' || activity.status === 'cancelled') {
    activity = await createActivity(kind, kind === 'training' ? { target_sets: 4, ...params } : { target_laps: 3, ...params });
  }
  if (!activity) return;
  try {
    await api.sendInvitation(userId, kind, { activity_id: activity.id });
    ui().toast('Einladung gesendet.', 'success', 'friend_add');
    ui().openPanel({ id: 'activity', activityId: activity.id });
  } catch (e) {
    toastErr(e);
  }
}

export async function inviteClub(userId: string): Promise<void> {
  try {
    await api.inviteToClub(userId);
    ui().toast('Club-Einladung gesendet.', 'success', 'club');
  } catch (e) {
    toastErr(e);
  }
}
