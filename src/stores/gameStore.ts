/**
 * Zentraler Spielzustand (einzige Quelle der Wahrheit) + Actions.
 * Actions rufen reine Systemfunktionen auf und übernehmen deren Ergebnis atomar.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { EXERCISE_MAP, SKILL_LABELS } from '../data/exercises';
import { getItem } from '../data/items';
import { spawnPosition } from '../data/maps';
import { QUEST_MAP, DAILY_QUEST_MAP } from '../data/quests';
import { isStyleLocked } from '../data/appearance';
import { bridge } from '../game/bridge';
import { audio } from '../services/audioService';
import { saveService } from '../services/saveService';
import { canJog, completeLap, drinkWater, finishRun, restOnBench, stretch, takeNap, watchTv } from '../systems/activities';
import { buyItem } from '../systems/economy';
import { consumeItem, cookRecipe, takeFreeMeal } from '../systems/food';
import { sortInventory } from '../systems/inventory';
import { completeShift } from '../systems/jobs';
import { createNewGame } from '../systems/newGame';
import { talkToNpc } from '../systems/npcs';
import { levelReward } from '../systems/progression';
import { applyQuestEvents, claimDailyQuest, claimQuest } from '../systems/quests';
import { advanceTime, canSleepNow, detectTimeSignals, sleepUntilMorning, type TimeContext } from '../systems/time';
import { beginSet, canStartSet, completeSet, finishSession, minigameDifficulty } from '../systems/training';
import { changeOutfit, equipItem, isEquipped, unequipItem, wearClothingItem } from '../systems/wardrobe';
import type { ActiveTraining, Appearance, ClothingSlot, GameEvent, GameState, Result, SetOutcome, SetResult, Settings, WorldPosition } from '../types/game';
import { useUiStore, type MinigameRequest } from './uiStore';

export const DEFAULT_SETTINGS: Settings = {
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.5,
  sfxVolume: 0.7,
  timeSpeed: 1,
  touchControls: 'auto',
  reduceMotion: false,
};

export interface CommitOptions {
  save?: boolean;
  silent?: boolean;
  sound?: Parameters<typeof audio.play>[0];
  toastKind?: 'success' | 'info';
}

interface GameStore {
  game: GameState | null;
  activeTraining: ActiveTraining | null;
  settings: Settings;
  lastSavedAt: number | null;
  saveError: string | null;

  // Lebenszyklus
  startNewGame: (name: string, appearance: Appearance) => void;
  loadState: (state: GameState) => void;
  quitToMenu: () => Promise<void>;
  saveNow: () => Promise<boolean>;
  syncPosition: () => void;
  setWorldPosition: (pos: WorldPosition) => void;
  setFlag: (key: string, value: boolean) => void;

  // Zeit
  tick: (minutes: number, ctx?: TimeContext) => void;

  // Inventar & Wirtschaft
  buy: (itemId: string, qty: number) => boolean;
  useItem: (itemId: string) => boolean;
  sortInventory: () => void;
  cook: (recipeId: string, prefer?: string) => boolean;
  takeFreeMeal: () => boolean;
  changeOutfit: (appearance: Appearance) => boolean;

  // Training
  openTraining: (exerciseId: string) => void;
  selectLoad: (loadIndex: number) => void;
  prepareSet: () => { ok: true; request: MinigameRequest } | { ok: false; error: string };
  finishSet: (result: SetResult) => SetOutcome | null;
  endTraining: () => void;

  // Aktivitäten
  sleep: () => boolean;
  nap: () => boolean;
  restBench: (inPark: boolean) => boolean;
  stretch: (inPark: boolean) => boolean;
  drinkWater: () => boolean;
  watchTv: () => boolean;
  canStartJog: () => boolean;
  jogLap: (seconds: number) => void;
  endJog: (laps: number) => void;
  talkTo: (npcId: string) => void;
  finishShift: (correct: number, total: number) => boolean;

  // Quests
  claimQuest: (questId: string) => boolean;
  claimDaily: (index: number) => boolean;

  // Einstellungen
  updateSettings: (patch: Partial<Settings>) => void;
  initSettings: () => Promise<void>;
}

const ui = () => useUiStore.getState();

/** Vergleicht Zustände und gibt Spielerfeedback (Level-up, Quests, Rekorde, Freischaltungen). */
function giveFeedback(prev: GameState, next: GameState, events: GameEvent[]) {
  if (next.player.level > prev.player.level) {
    const rewards = [];
    for (let l = prev.player.level + 1; l <= next.player.level; l++) rewards.push(levelReward(l));
    audio.play('levelup');
    bridge.fx('levelup');
    ui().showLevelUp(next.player.level, rewards);
  }
  for (const k of Object.keys(next.skills) as (keyof GameState['skills'])[]) {
    if (next.skills[k].level > prev.skills[k].level) ui().toast(`${SKILL_LABELS[k]} steigt auf Level ${next.skills[k].level}!`, 'xp', k);
  }
  for (const [id, q] of Object.entries(next.quests)) {
    if (q.status === 'completed' && prev.quests[id]?.status === 'active') {
      ui().toast(`Quest erfüllt: ${QUEST_MAP[id]?.title ?? id} – Belohnung im Questbuch abholen!`, 'quest', 'quest');
      audio.play('quest');
    }
    if (q.status === 'active' && prev.quests[id]?.status === 'locked') ui().toast(`Neue Quest: ${QUEST_MAP[id]?.title ?? id}`, 'quest', 'quest');
  }
  next.dailyQuests.quests.forEach((q, i) => {
    const before = prev.dailyQuests.quests[i];
    if (q.status === 'completed' && before?.status === 'active' && before.templateId === q.templateId) {
      ui().toast(`Tagesaufgabe erfüllt: ${DAILY_QUEST_MAP[q.templateId]?.title ?? ''}`, 'quest', 'quest');
      audio.play('quest');
    }
  });
  if (events.some((e) => e.type === 'record_improved')) {
    ui().toast('Neuer persönlicher Rekord!', 'record', 'trophy');
    audio.play('record');
  }
  for (const u of next.unlocks) {
    if (!prev.unlocks.includes(u) && u.startsWith('style:')) {
      const style = u.slice(6);
      const slot = (['top', 'bottom', 'shoes', 'accessory'] as ClothingSlot[]).find((s) => isStyleLocked(s, style));
      if (slot) ui().toast('Neuer Kleidungsstil im Kleiderschrank freigeschaltet!', 'success', 'star');
    }
  }
}

let lastAutosave = 0;

export const useGameStore = create<GameStore>()(
  subscribeWithSelector((set, get) => {
    /**
     * Übernimmt ein Systemergebnis: Quest-Ereignisse anwenden, Feedback geben, Zeitsignale prüfen, ggf. speichern.
     */
    const commit = (result: Result, opts: CommitOptions = {}): boolean => {
      const prev = get().game;
      if (!prev) return false;
      if (!result.ok) {
        if (!opts.silent) {
          ui().toast(result.error, 'error');
          audio.play('error');
        }
        return false;
      }
      const next = applyQuestEvents(result.state, result.events);
      set({ game: next });
      giveFeedback(prev, next, result.events);
      if (result.message && !opts.silent) ui().toast(result.message, opts.toastKind ?? 'success');
      if (opts.sound) audio.play(opts.sound);
      handleTimeSignals(prev, next);
      if (opts.save) void get().saveNow();
      return true;
    };

    const handleTimeSignals = (prev: GameState, next: GameState) => {
      const signals = detectTimeSignals(prev, next);
      if (signals.includes('bedtime_reminder')) {
        set({ game: { ...next, flags: { ...next.flags, bedtimeReminded: true } } });
        ui().toast('Es ist 23:00 Uhr – Zeit, ins Bett zu gehen!', 'warning', 'moon');
        audio.play('bell');
      }
      if (signals.includes('collapse')) collapse();
    };

    const collapse = () => {
      const g = get().game;
      if (!g) return;
      if (get().activeTraining) set({ activeTraining: null });
      ui().closePanel();
      ui().setJog(null);
      bridge.setJogging(false);
      const { state, summary } = sleepUntilMorning(g, { collapsed: true });
      const pos = spawnPosition('home', 'bed');
      set({ game: { ...applyQuestEvents(state, [{ type: 'slept' }]), world: { mapId: 'home', ...pos } } });
      bridge.requestTravel('home', 'bed');
      ui().showSleepSummary(summary);
      audio.play('sleep');
      void get().saveNow();
    };

    return {
      game: null,
      activeTraining: null,
      settings: { ...DEFAULT_SETTINGS },
      lastSavedAt: null,
      saveError: null,

      startNewGame: (name, appearance) => {
        const state = createNewGame(name, appearance);
        set({ game: state, activeTraining: null, lastSavedAt: null, saveError: null });
        void get().saveNow();
      },

      loadState: (state) => set({ game: state, activeTraining: null, saveError: null }),

      quitToMenu: async () => {
        await get().saveNow();
        set({ game: null, activeTraining: null });
      },

      saveNow: async () => {
        get().syncPosition();
        const g = get().game;
        if (!g) return false;
        try {
          await saveService.save(g);
          lastAutosave = Date.now();
          set({ lastSavedAt: Date.now(), saveError: null });
          return true;
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Speichern fehlgeschlagen.';
          set({ saveError: msg });
          ui().toast(msg, 'error');
          return false;
        }
      },

      syncPosition: () => {
        const g = get().game;
        const pos = bridge.getPosition();
        if (g && pos) set({ game: { ...g, world: pos } });
      },

      setWorldPosition: (pos) => {
        const g = get().game;
        if (g) set({ game: { ...g, world: pos } });
      },

      setFlag: (key, value) => {
        const g = get().game;
        if (g) set({ game: { ...g, flags: { ...g.flags, [key]: value } } });
      },

      tick: (minutes, ctx) => {
        const prev = get().game;
        if (!prev || minutes <= 0) return;
        const next = advanceTime(prev, minutes, ctx);
        set({ game: next });
        handleTimeSignals(prev, next);
        if (Date.now() - lastAutosave > 60_000) void get().saveNow();
      },

      buy: (itemId, qty) => {
        const g = get().game;
        if (!g) return false;
        return commit(buyItem(g, itemId, qty), { save: true, sound: 'coin' });
      },

      useItem: (itemId) => {
        const g = get().game;
        const def = getItem(itemId);
        if (!g || !def) return false;
        if (def.category === 'clothing') return commit(wearClothingItem(g, itemId), { save: true, sound: 'cloth' });
        if (def.category === 'equipment')
          return commit(isEquipped(g, itemId) ? unequipItem(g, itemId) : equipItem(g, itemId), { save: true, sound: 'equip' });
        return commit(consumeItem(g, itemId), { save: true, sound: def.category === 'consumable' ? 'drink' : 'eat' });
      },

      sortInventory: () => {
        const g = get().game;
        if (!g) return;
        set({ game: { ...g, inventory: sortInventory(g.inventory) } });
        audio.play('click');
      },

      cook: (recipeId, prefer) => {
        const g = get().game;
        if (!g) return false;
        return commit(cookRecipe(g, recipeId, prefer), { save: true, sound: 'cook' });
      },

      takeFreeMeal: () => {
        const g = get().game;
        if (!g) return false;
        return commit(takeFreeMeal(g), { sound: 'pickup' });
      },

      changeOutfit: (appearance) => {
        const g = get().game;
        if (!g) return false;
        return commit(changeOutfit(g, appearance), { save: true, sound: 'cloth' });
      },

      openTraining: (exerciseId) => {
        const g = get().game;
        const ex = EXERCISE_MAP[exerciseId];
        if (!g || !ex) return;
        const cur = get().activeTraining;
        if (cur && cur.exerciseId === exerciseId) return;
        // Standard: schwerste freigeschaltete Last, die zuletzt erfolgreich war – sonst die erste.
        const best = g.stats.byExercise[exerciseId]?.bestLoad ?? 0;
        let loadIndex = 0;
        ex.loads.forEach((l, i) => {
          if (l.value <= best && g.skills[ex.skill].level >= l.requiredLevel) loadIndex = i;
        });
        set({ activeTraining: { exerciseId, loadIndex, setsDone: 0, successfulSets: 0, xpEarned: 0, lastOutcome: null } });
      },

      selectLoad: (loadIndex) => {
        const t = get().activeTraining;
        if (t) set({ activeTraining: { ...t, loadIndex } });
      },

      prepareSet: () => {
        const g = get().game;
        const t = get().activeTraining;
        if (!g || !t) return { ok: false, error: 'Kein Training aktiv.' };
        const check = canStartSet(g, t.exerciseId, t.loadIndex);
        if (!check.ok) return check;
        const r = beginSet(g, t.exerciseId, t.loadIndex);
        if (!r.ok) return r;
        set({ game: r.state });
        const ex = EXERCISE_MAP[t.exerciseId];
        const diff = minigameDifficulty(r.state, t.exerciseId, t.loadIndex);
        return {
          ok: true,
          request: { type: ex.minigame, exerciseId: ex.id, loadIndex: t.loadIndex, intensity: diff.intensity, staminaBonus: diff.staminaBonus, reps: ex.repsPerSet },
        };
      },

      finishSet: (result) => {
        const g = get().game;
        const t = get().activeTraining;
        if (!g || !t) return null;
        const r = completeSet(g, result);
        if ('error' in r) {
          ui().toast(r.error, 'error');
          return null;
        }
        commit({ ok: true, state: r.state, events: r.events }, { silent: true });
        set({
          activeTraining: {
            ...t,
            setsDone: t.setsDone + 1,
            successfulSets: t.successfulSets + (r.outcome.successful ? 1 : 0),
            xpEarned: t.xpEarned + r.outcome.xp,
            lastOutcome: r.outcome,
          },
        });
        audio.play(r.outcome.successful ? 'success' : 'fail');
        return r.outcome;
      },

      endTraining: () => {
        const g = get().game;
        const t = get().activeTraining;
        set({ activeTraining: null });
        if (!g || !t) return;
        if (t.setsDone > 0) {
          const ok = commit(finishSession(g, t.exerciseId, t.successfulSets, t.setsDone), { save: true, silent: true });
          if (ok && t.successfulSets > 0) ui().toast(`Training beendet: ${t.setsDone} Sätze, +${t.xpEarned} XP`, 'success', 'dumbbell');
          else if (ok) ui().toast('Training beendet. Beim nächsten Mal klappt es besser!', 'info', 'dumbbell');
        }
      },

      sleep: () => {
        const g = get().game;
        if (!g) return false;
        if (!canSleepNow(g.time.minutes)) {
          ui().toast('Es ist noch zu früh zum Schlafen. Wie wäre es mit einem Nickerchen?', 'info', 'moon');
          return false;
        }
        const { state, summary } = sleepUntilMorning(g);
        const pos = spawnPosition('home', 'bed');
        const next = applyQuestEvents(state, [{ type: 'slept' }]);
        set({ game: { ...next, world: { mapId: 'home', ...pos } }, activeTraining: null });
        bridge.requestTravel('home', 'bed', true);
        ui().showSleepSummary(summary);
        audio.play('sleep');
        void get().saveNow();
        return true;
      },

      nap: () => {
        const g = get().game;
        if (!g) return false;
        return commit(takeNap(g), { save: true, sound: 'sleep' });
      },

      restBench: (inPark) => {
        const g = get().game;
        if (!g) return false;
        return commit(restOnBench(g, inPark), { sound: 'relax' });
      },

      stretch: (inPark) => {
        const g = get().game;
        if (!g) return false;
        return commit(stretch(g, inPark), { sound: 'relax' });
      },

      drinkWater: () => {
        const g = get().game;
        if (!g) return false;
        return commit(drinkWater(g), { sound: 'drink' });
      },

      watchTv: () => {
        const g = get().game;
        if (!g) return false;
        return commit(watchTv(g), { sound: 'click' });
      },

      canStartJog: () => {
        const g = get().game;
        if (!g) return false;
        const c = canJog(g);
        if (!c.ok) {
          ui().toast(c.error, 'error');
          audio.play('error');
        }
        return c.ok;
      },

      jogLap: (seconds) => {
        const g = get().game;
        if (!g) return;
        commit(completeLap(g, seconds), { sound: 'lap' });
      },

      endJog: (laps) => {
        const g = get().game;
        if (!g) return;
        commit(finishRun(g, laps), { save: true, silent: true });
      },

      talkTo: (npcId) => {
        const g = get().game;
        if (!g) return;
        commit(talkToNpc(g, npcId), { silent: true });
      },

      finishShift: (correct, total) => {
        const g = get().game;
        if (!g) return false;
        return commit(completeShift(g, correct, total), { save: true, sound: 'coin' });
      },

      claimQuest: (questId) => {
        const g = get().game;
        if (!g) return false;
        return commit(claimQuest(g, questId), { save: true, sound: 'reward' });
      },

      claimDaily: (index) => {
        const g = get().game;
        if (!g) return false;
        return commit(claimDailyQuest(g, index), { save: true, sound: 'reward' });
      },

      updateSettings: (patch) => {
        const settings = { ...get().settings, ...patch };
        set({ settings });
        audio.applySettings(settings);
        void saveService.saveSettings(settings);
      },

      initSettings: async () => {
        const stored = await saveService.loadSettings();
        const settings: Settings = { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
        if (![0.5, 1, 2].includes(settings.timeSpeed)) settings.timeSpeed = 1;
        settings.musicVolume = Math.max(0, Math.min(1, Number(settings.musicVolume) || 0));
        settings.sfxVolume = Math.max(0, Math.min(1, Number(settings.sfxVolume) || 0));
        set({ settings });
        audio.applySettings(settings);
      },
    };
  }),
);

/** Hook-Helfer: liefert einen Wert aus dem aktiven Spielstand (nur im Spiel verwenden). */
export function useGame<T>(selector: (g: GameState) => T): T {
  return useGameStore((s) => selector(s.game as GameState));
}

export const getGame = () => useGameStore.getState().game;
