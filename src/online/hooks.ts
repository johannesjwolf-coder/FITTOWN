/**
 * Entkoppelte Signale vom Spielkern an die Online-Schicht (verhindert Import-Zyklen Store ↔ Online).
 * Der Spielkern funktioniert ohne Abonnenten (Gastmodus) unverändert.
 */
import type { OnlineCounters } from './types';
import type { SetResult } from '../types/game';
import { Emitter } from '../utils/emitter';

interface OnlineHookEvents extends Record<string, unknown> {
  setStart: { exerciseId: string; loadIndex: number };
  setFinish: { result: SetResult };
  lapStart: Record<string, never>;
  lapFinish: { seconds: number };
  runEnd: { laps: number };
  shiftStart: Record<string, never>;
  shiftFinish: { correct: number; total: number };
  cooked: { recipeId: string };
  emote: { emoteId: string; quick?: number };
  appearanceChanged: Record<string, never>;
  titleChanged: { titleId: string | null };
  progressChanged: Record<string, never>;
}

export const onlineHooks = new Emitter<OnlineHookEvents>();

let counters: OnlineCounters | null = null;
export const getOnlineCounters = () => counters;
export const setOnlineCounters = (c: OnlineCounters | null) => {
  counters = c;
};
