/**
 * Cloud-Speicherstand: lokal zuerst (offline-fähig), Cloud als Sicherung und Geräte-Wechsel.
 * – Nach dem Anmelden: Abgleich lokal ↔ Cloud (Konflikt → Spieler entscheidet)
 * – Gast-Spielstände werden übernommen (Migration), zählen aber NICHT als verifizierte Ranglistenleistung
 * – Pushes gedrosselt (Netzwerk/Kosten), sofort bei wichtigen Momenten (Schlafen, Beenden)
 */
import { parseSave, saveService, serializeSave } from '../services/saveService';
import { useGameStore } from '../stores/gameStore';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { SAVE_VERSION } from '../systems/newGame';
import type { GameState } from '../types/game';
import { fetchCloudSave, pushCloudSave } from './api';
import { onOnlineReady } from './auth';
import { errorMessage } from './errors';

const MIN_PUSH_INTERVAL_MS = 20_000;
let lastPush = 0;
let pending: GameState | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let linked = false;

const os = () => useOnlineStore.getState();
const setCloud = (patch: Partial<ReturnType<typeof os>['cloud']>) => os().set({ cloud: { ...os().cloud, ...patch } });

function deviceName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  return 'Browser';
}

const summary = (g: GameState) => `${g.player.name} · Tag ${g.time.day} · Level ${g.player.level}`;

async function doPush(state: GameState) {
  if (os().status !== 'ready' || !linked) return;
  setCloud({ syncing: true });
  try {
    const env = JSON.parse(serializeSave(state)) as { savedAt: string };
    await pushCloudSave(JSON.parse(serializeSave(state)), SAVE_VERSION, env.savedAt, deviceName());
    lastPush = Date.now();
    setCloud({ syncing: false, lastSyncAt: lastPush, error: null });
  } catch (e) {
    setCloud({ syncing: false, error: errorMessage(e) });
  }
}

/** Gedrosselter Upload; `force` lädt sofort hoch. */
export function scheduleCloudPush(state: GameState, force = false) {
  pending = state;
  if (timer) return;
  const wait = force ? 0 : Math.max(0, MIN_PUSH_INTERVAL_MS - (Date.now() - lastPush));
  timer = setTimeout(() => {
    timer = null;
    const s = pending;
    pending = null;
    if (s) void doPush(s);
  }, wait);
}

/** Abgleich nach Anmeldung bzw. beim Spielstart. */
export async function reconcileCloud(): Promise<void> {
  if (os().status !== 'ready') return;
  setCloud({ syncing: true, error: null });
  try {
    const row = await fetchCloudSave();
    const local = useGameStore.getState().game;
    const localPeek = local ? null : await saveService.load();
    const localState = local ?? (localPeek && localPeek.ok ? localPeek.state : null);
    if (!row) {
      linked = true;
      if (localState) {
        await doPush(localState);
        useUiStore.getState().toast('Dein lokaler Spielstand ist jetzt in der Cloud gesichert.', 'success', 'cloud');
      }
      setCloud({ syncing: false });
      return;
    }
    const cloudParsed = parseSave(JSON.stringify(row.data));
    if (!cloudParsed.ok) {
      linked = true;
      setCloud({ syncing: false, error: 'Cloud-Spielstand beschädigt – der lokale Stand wird beim nächsten Speichern hochgeladen.' });
      return;
    }
    if (!localState) {
      // Gerätewechsel: Cloud-Stand lokal übernehmen, damit "Spiel fortsetzen" ihn lädt.
      await saveService.importSave(JSON.stringify(row.data));
      linked = true;
      setCloud({ syncing: false, lastSyncAt: Date.now() });
      useUiStore.getState().toast('Cloud-Spielstand geladen.', 'success', 'cloud');
      return;
    }
    const localSavedAt = (await currentLocalSavedAt()) ?? null;
    const same = localSavedAt === cloudParsed.savedAt || JSON.stringify(localState.player) === JSON.stringify(cloudParsed.state.player) && localState.time.day === cloudParsed.state.time.day;
    if (same) {
      linked = true;
      setCloud({ syncing: false, lastSyncAt: Date.now() });
      return;
    }
    setCloud({
      syncing: false,
      conflict: { localSavedAt, cloudSavedAt: cloudParsed.savedAt, localSummary: summary(localState), cloudSummary: summary(cloudParsed.state) },
    });
  } catch (e) {
    setCloud({ syncing: false, error: errorMessage(e) });
  }
}

async function currentLocalSavedAt(): Promise<string | null> {
  const r = await saveService.load();
  return r.ok ? r.savedAt : null;
}

/** Konfliktlösung: lokalen Stand behalten und hochladen. */
export async function resolveUseLocal(): Promise<void> {
  linked = true;
  setCloud({ conflict: null });
  const local = useGameStore.getState().game;
  const r = local ? { ok: true as const, state: local } : await saveService.load();
  if (r.ok) await doPush(r.state);
}

/** Konfliktlösung: Cloud-Stand übernehmen (lokaler Stand wird als Backup behalten). */
export async function resolveUseCloud(): Promise<void> {
  const row = await fetchCloudSave();
  if (!row) return;
  const r = await saveService.importSave(JSON.stringify(row.data));
  linked = true;
  setCloud({ conflict: null });
  if (r.ok && useGameStore.getState().game) useGameStore.getState().loadState(r.state);
  useUiStore.getState().toast('Cloud-Spielstand übernommen.', 'success', 'cloud');
}

let installed = false;
export function installCloudSync() {
  if (installed) return;
  installed = true;
  saveService.onSaved((state) => scheduleCloudPush(state));
  onOnlineReady((ready) => {
    if (ready) void reconcileCloud();
    else linked = false;
  });
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && pending) scheduleCloudPush(pending, true);
    });
}
