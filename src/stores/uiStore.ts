/**
 * Transienter UI-Zustand (wird nicht gespeichert): Bildschirm, Panels, Dialoge, Toasts, Minigames, Hinweise.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { MinigameType, SetResult, ShopCategory } from '../types/game';
import type { SleepSummary } from '../systems/time';
import type { LevelReward } from '../systems/progression';

export type Screen = 'menu' | 'creator' | 'game';

export type PanelId =
  | 'inventory'
  | 'profile'
  | 'stats'
  | 'quests'
  | 'skills'
  | 'settings'
  | 'pause'
  | 'shop'
  | 'kitchen'
  | 'training'
  | 'wardrobe'
  | 'bed'
  | 'job'
  | 'help'
  // 2.0
  | 'worldmap'
  | 'social'
  | 'leaderboards'
  | 'career'
  | 'season'
  | 'events'
  | 'clubs'
  | 'collection'
  | 'notifications'
  | 'account'
  | 'playerProfile'
  | 'community'
  | 'activity';

export interface PanelState {
  id: PanelId;
  shopCategory?: ShopCategory;
  exerciseId?: string;
  /** Küche: true = nur Essen (Kühlschrank/Tisch), false = Kochen. */
  kitchenTab?: 'cook' | 'eat' | 'pantry';
  /** 2.0: Kontext für Online-Panels. */
  playerId?: string;
  clubId?: string;
  eventId?: string;
  activityId?: string;
  tab?: string;
}

/** Kontextmenü beim Antippen eines anderen Spielers in der Welt. */
export interface PlayerMenuState {
  userId: string;
  /** Bildschirmkoordinaten (CSS-Pixel) */
  x: number;
  y: number;
}

export interface DialogOption {
  label: string;
  onSelect: () => void;
  primary?: boolean;
}

export interface DialogState {
  speaker?: string;
  npcId?: string;
  title?: string;
  text: string;
  options?: DialogOption[];
}

export type ToastKind = 'info' | 'success' | 'warning' | 'error' | 'xp' | 'coins' | 'quest' | 'record';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
  icon?: string;
}

export interface MinigameRequest {
  type: MinigameType;
  exerciseId?: string;
  loadIndex?: number;
  /** 0 … 1 */
  intensity: number;
  staminaBonus?: number;
  reps: number;
}

export interface SortingResult {
  correct: number;
  total: number;
}

export type MinigameOutcome = { kind: 'set'; result: SetResult } | { kind: 'sorting'; result: SortingResult } | { kind: 'aborted' };

export interface ActiveMinigame {
  id: number;
  request: MinigameRequest;
  onComplete: (outcome: MinigameOutcome) => void;
}

export interface JogHud {
  laps: number;
  lapStartedAt: number;
  lastLap: number | null;
  bestLap: number | null;
  nextCheckpoint: number;
}

export interface Prompt {
  label: string;
  verb: string;
}

interface UiState {
  screen: Screen;
  panel: PanelState | null;
  dialog: DialogState | null;
  toasts: Toast[];
  minigame: ActiveMinigame | null;
  prompt: Prompt | null;
  levelUp: { level: number; rewards: LevelReward[] } | null;
  sleepSummary: SleepSummary | null;
  jog: JogHud | null;
  tutorialOpen: boolean;
  fading: boolean;
  confirm: { title: string; text: string; confirmLabel: string; danger?: boolean; onConfirm: () => void } | null;
  playerMenu: PlayerMenuState | null;
  emoteWheel: boolean;
  minimapCollapsed: boolean;
  /** Grosses Overlay bei Karriere-Rangaufstieg. */
  rankUp: { tier: string } | null;

  setScreen: (s: Screen) => void;
  openPanel: (p: PanelState) => void;
  closePanel: () => void;
  togglePanel: (id: PanelId) => void;
  showDialog: (d: DialogState) => void;
  closeDialog: () => void;
  toast: (text: string, kind?: ToastKind, icon?: string) => void;
  dismissToast: (id: number) => void;
  startMinigame: (request: MinigameRequest, onComplete: (o: MinigameOutcome) => void) => void;
  finishMinigame: (outcome: MinigameOutcome) => void;
  setPrompt: (p: Prompt | null) => void;
  showLevelUp: (level: number, rewards: LevelReward[]) => void;
  closeLevelUp: () => void;
  showSleepSummary: (s: SleepSummary | null) => void;
  setJog: (j: JogHud | null) => void;
  setTutorial: (open: boolean) => void;
  setFading: (f: boolean) => void;
  askConfirm: (c: UiState['confirm']) => void;
  setPlayerMenu: (m: PlayerMenuState | null) => void;
  setEmoteWheel: (open: boolean) => void;
  setMinimapCollapsed: (c: boolean) => void;
  showRankUp: (tier: string | null) => void;
  resetForMenu: () => void;
}

let toastId = 1;
let minigameId = 1;

export const useUiStore = create<UiState>()(
  subscribeWithSelector((set, get) => ({
    screen: 'menu',
    panel: null,
    dialog: null,
    toasts: [],
    minigame: null,
    prompt: null,
    levelUp: null,
    sleepSummary: null,
    jog: null,
    tutorialOpen: false,
    fading: false,
    confirm: null,
    playerMenu: null,
    emoteWheel: false,
    minimapCollapsed: false,
    rankUp: null,

    setScreen: (screen) => set({ screen }),
    openPanel: (panel) => set({ panel, dialog: null }),
    closePanel: () => set({ panel: null }),
    togglePanel: (id) => set((s) => ({ panel: s.panel?.id === id ? null : { id } })),
    showDialog: (dialog) => set({ dialog }),
    closeDialog: () => set({ dialog: null }),
    toast: (text, kind = 'info', icon) => {
      const id = toastId++;
      set((s) => ({ toasts: [...s.toasts.slice(-4), { id, text, kind, icon }] }));
      const ttl = kind === 'error' || kind === 'warning' ? 4200 : 3200;
      setTimeout(() => get().dismissToast(id), ttl);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    startMinigame: (request, onComplete) => set({ minigame: { id: minigameId++, request, onComplete } }),
    finishMinigame: (outcome) => {
      const mg = get().minigame;
      set({ minigame: null });
      mg?.onComplete(outcome);
    },
    setPrompt: (prompt) => {
      const cur = get().prompt;
      if (cur?.label === prompt?.label && cur?.verb === prompt?.verb) return;
      set({ prompt });
    },
    showLevelUp: (level, rewards) => set({ levelUp: { level, rewards } }),
    closeLevelUp: () => set({ levelUp: null }),
    showSleepSummary: (sleepSummary) => set({ sleepSummary }),
    setJog: (jog) => set({ jog }),
    setTutorial: (tutorialOpen) => set({ tutorialOpen }),
    setFading: (fading) => set({ fading }),
    askConfirm: (confirm) => set({ confirm }),
    setPlayerMenu: (playerMenu) => set({ playerMenu }),
    setEmoteWheel: (emoteWheel) => set({ emoteWheel }),
    setMinimapCollapsed: (minimapCollapsed) => set({ minimapCollapsed }),
    showRankUp: (tier) => set({ rankUp: tier ? { tier } : null }),
    resetForMenu: () =>
      set({ panel: null, dialog: null, minigame: null, prompt: null, levelUp: null, sleepSummary: null, jog: null, tutorialOpen: false, confirm: null, playerMenu: null, emoteWheel: false, rankUp: null }),
  })),
);

/** Ist die Spielwelt blockiert (keine Bewegung, keine Zeit)? */
export function isWorldBlocked(
  s: Pick<UiState, 'panel' | 'dialog' | 'minigame' | 'levelUp' | 'sleepSummary' | 'tutorialOpen' | 'confirm' | 'fading' | 'screen' | 'rankUp'> = useUiStore.getState(),
): boolean {
  return Boolean(s.screen !== 'game' || s.panel || s.dialog || s.minigame || s.levelUp || s.sleepSummary || s.tutorialOpen || s.confirm || s.fading || s.rankUp);
}
