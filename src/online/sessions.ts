/**
 * Servervalidierte Ergebnisse: Für jede kompetitiv relevante Aktion wird VOR dem Spielen eine Session mit
 * Serverzeitstempel geöffnet und danach das Ergebnis eingereicht. Der Server prüft Plausibilität und vergibt
 * verifizierte XP, Rekorde, Saisonpunkte, Challenge-/Event-/Community-Fortschritt. Lokal läuft alles weiter,
 * auch wenn der Server ein Ergebnis ablehnt oder offline ist.
 */
import { useGameStore } from '../stores/gameStore';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { EXERCISE_MAP } from '../data/exercises';
import * as api from './api';
import { onlineHooks } from './hooks';
import { refreshCounters } from './auth';
import type { SessionKind, SessionParams, SubmitSummary, UUID } from './types';

const os = () => useOnlineStore.getState();
const ready = () => os().status === 'ready';

let pendingSet: Promise<UUID | null> | null = null;
let pendingLap: Promise<UUID | null> | null = null;
let pendingShift: Promise<UUID | null> | null = null;

async function open(kind: SessionKind, params: SessionParams): Promise<UUID | null> {
  if (!ready()) return null;
  try {
    const s = await api.startSession(kind, params);
    return s.session_id;
  } catch {
    return null;
  }
}

/** Passende Kontexte (gemeinsame Aktivität, Event) für eine Session ermitteln. */
function context(kind: SessionKind, exerciseId?: string): SessionParams {
  const params: SessionParams = {};
  const act = os().activity;
  if (act && act.status === 'running') {
    if (kind === 'training_set' && act.kind === 'training' && (!act.params.exercise_id || act.params.exercise_id === exerciseId)) params.activity_id = act.id;
    if (kind === 'jog_lap' && (act.kind === 'jogging' || act.kind === 'race')) params.activity_id = act.id;
  }
  const now = Date.now();
  for (const ev of os().events) {
    if (!ev.joined || new Date(ev.starts_at).getTime() > now || new Date(ev.ends_at).getTime() < now) continue;
    if (kind === 'training_set' && ev.metric === 'strength_score' && exerciseId === 'bench_press') params.event_instance_id = ev.id;
    if (kind === 'jog_lap' && (ev.metric === 'fastest_lap' || ev.metric === 'distance')) params.event_instance_id = ev.id;
  }
  return params;
}

function handleSummary(s: SubmitSummary) {
  const ui = useUiStore.getState();
  os().set({ lastVerified: { verified: s.verified, xp: s.xp, seasonPoints: s.season_points, reason: s.reason, at: Date.now() } });
  if (!s.accepted) return;
  if (s.level_up) ui.toast(`Ranglisten-Level ${s.level} erreicht!`, 'xp', 'leaderboard');
  if (s.new_records.length && s.verified) ui.toast('Verifizierter Rekord – ab in die Rangliste!', 'record', 'leaderboard');
  for (const c of s.challenges_completed) ui.toast(`Online-Challenge geschafft: ${c}`, 'quest', 'season');
  if (s.event?.improved) ui.toast('Neue Bestleistung im Event!', 'record', 'event');
  if (s.activity) window.dispatchEvent(new CustomEvent('fittown:activity-update'));
  if (s.activity?.completed || s.challenges_completed.length) void refreshCounters();
}

async function submit(idPromise: Promise<UUID | null> | null, result: Parameters<typeof api.submitSession>[1]) {
  const id = idPromise ? await idPromise : null;
  if (!id || !ready()) return;
  try {
    handleSummary(await api.submitSession(id, result));
  } catch {
    /* Netzwerkfehler: lokal bereits gewertet, online nicht – kein Spielfortschritt geht verloren */
  }
}

let installed = false;
export function installSessionReporting() {
  if (installed) return;
  installed = true;
  onlineHooks.on('setStart', ({ exerciseId, loadIndex }) => {
    pendingSet = open('training_set', { exercise_id: exerciseId, load_index: loadIndex, ...context('training_set', exerciseId) });
  });
  onlineHooks.on('setFinish', ({ result }) => {
    const ex = EXERCISE_MAP[result.exerciseId];
    const p = pendingSet;
    pendingSet = null;
    if (!ex) return;
    void submit(p, {
      reps: result.reps,
      perfect: result.perfect,
      misses: result.misses,
      ...(ex.minigame === 'endurance' ? { distance: Math.round(result.distance ?? 0), zone_ratio: result.zoneRatio ?? 0 } : {}),
    });
  });
  onlineHooks.on('lapStart', () => {
    pendingLap = open('jog_lap', context('jog_lap'));
  });
  onlineHooks.on('lapFinish', ({ seconds }) => {
    const p = pendingLap;
    pendingLap = null;
    void submit(p, { seconds: Math.round(seconds * 100) / 100 });
  });
  onlineHooks.on('runEnd', () => {
    pendingLap = null;
  });
  // Schicht: Session beim Start des Sortier-Minigames
  useUiStore.subscribe(
    (s) => s.minigame,
    (mg) => {
      if (mg?.request.type === 'sorting') pendingShift = open('shift', {});
    },
  );
  onlineHooks.on('shiftFinish', ({ correct, total }) => {
    const p = pendingShift;
    pendingShift = null;
    void submit(p, { correct, total });
  });
  onlineHooks.on('cooked', ({ recipeId }) => {
    const p = open('cook', { recipe_id: recipeId });
    setTimeout(() => void submit(p, {}), 1500);
  });
  // Achievements/Titel gelegentlich mit dem Server abgleichen (Server prüft selbst, was er verifizieren kann)
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  onlineHooks.on('progressChanged', () => {
    if (!ready() || syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = null;
      const g = useGameStore.getState().game;
      if (!g || !ready()) return;
      void api.syncAchievements(Object.keys(g.achievements)).catch(() => undefined);
      void api
        .syncTitles(g.unlocks.filter((u) => u.startsWith('title:')).map((u) => u.slice(6)))
        .catch(() => undefined);
    }, 15_000);
  });
}
