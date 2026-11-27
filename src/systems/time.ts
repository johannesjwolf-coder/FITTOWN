/**
 * Spielzeit: Fortschreiten der Uhr, Bedürfnis-Verfall, Erinnerungen, Schlaf und Tageswechsel.
 */
import { NEEDS_CONFIG, TIME_CONFIG } from '../config/balancing';
import type { DailyCounters, GameState, Needs } from '../types/game';
import { applyNeedsDelta } from './needs';
import { generateDailyQuests } from './quests';

export type TimeSignal = 'bedtime_reminder' | 'collapse';

export interface TimeContext {
  inPark?: boolean;
}

/** Verfall/Erholung der Bedürfnisse für `minutes` wache Spielminuten. */
export function awakeNeedsChange(needs: Needs, minutes: number, ctx: TimeContext = {}): Needs {
  const h = minutes / 60;
  const rate = NEEDS_CONFIG.perHourAwake;
  let next = applyNeedsDelta(needs, { energy: rate.energy * h, satiety: rate.satiety * h, regeneration: rate.regeneration * h });
  const d = NEEDS_CONFIG.wellbeingDrift;
  let wb = 0;
  if (next.satiety < d.lowThreshold || next.energy < d.lowThreshold) wb += d.lowPenaltyPerHour * h;
  else if (next.satiety >= d.balancedThreshold && next.energy >= d.balancedThreshold && next.regeneration >= d.balancedThreshold)
    wb += d.balancedBonusPerHour * h;
  if (ctx.inPark) wb += NEEDS_CONFIG.parkWellbeingPerHour * h;
  if (wb) next = applyNeedsDelta(next, { wellbeing: wb });
  return next;
}

/** Lässt wache Spielzeit vergehen (Uhr + Bedürfnisse). */
export function advanceTime(state: GameState, minutes: number, ctx: TimeContext = {}): GameState {
  if (!(minutes > 0)) return state;
  return {
    ...state,
    time: { ...state.time, minutes: state.time.minutes + minutes },
    needs: awakeNeedsChange(state.needs, minutes, ctx),
  };
}

/** Erkennt Uhrzeit-Signale zwischen zwei Zuständen (Erinnerung 23:00, Erschöpfung 02:00). */
export function detectTimeSignals(prev: GameState, next: GameState): TimeSignal[] {
  const out: TimeSignal[] = [];
  if (next.time.day !== prev.time.day) return out;
  const r = TIME_CONFIG.bedtimeReminderMinute;
  if (prev.time.minutes < r && next.time.minutes >= r && !next.flags.bedtimeReminded) out.push('bedtime_reminder');
  if (next.time.minutes >= TIME_CONFIG.collapseMinute) out.push('collapse');
  return out;
}

export const emptyDailyCounters = (day: number): DailyCounters => ({
  day,
  setsByExercise: {},
  freeMealsTaken: 0,
  shiftsDone: 0,
  stretches: 0,
  benchRests: 0,
  waterDrinks: 0,
  laps: 0,
  mealsEaten: 0,
  tvWatched: 0,
});

/** Ob regulär geschlafen werden darf (sonst nur Nickerchen). */
export const canSleepNow = (minutes: number) => minutes >= 18 * 60;

export interface SleepSummary {
  hours: number;
  collapsed: boolean;
  wellRested: boolean;
  newDay: number;
}

/**
 * Schlafen bis 07:00 des Folgetags. Startet einen neuen Tag (Tageszähler, tägliche Quests).
 */
export function sleepUntilMorning(state: GameState, opts: { collapsed?: boolean } = {}): { state: GameState; summary: SleepSummary } {
  const collapsed = Boolean(opts.collapsed);
  const hours = Math.max(0, Math.min(12, (TIME_CONFIG.wakeMinuteNextDay - state.time.minutes) / 60));
  const r = NEEDS_CONFIG.perHourSleep;
  let needs = applyNeedsDelta(state.needs, {
    energy: r.energy * hours,
    satiety: r.satiety * hours,
    regeneration: r.regeneration * hours,
    wellbeing: r.wellbeing * hours,
  });
  const wellRested = !collapsed && hours >= NEEDS_CONFIG.wellRestedHours;
  if (wellRested) needs = applyNeedsDelta(needs, { wellbeing: NEEDS_CONFIG.wellRestedWellbeing });
  if (collapsed) {
    needs = { ...needs, energy: Math.min(needs.energy, NEEDS_CONFIG.collapseEnergyCap) };
    needs = applyNeedsDelta(needs, { wellbeing: NEEDS_CONFIG.collapseWellbeingPenalty });
  }
  // Morgens hat man etwas Hunger, aber nie "leer".
  needs = { ...needs, satiety: Math.max(needs.satiety, 15) };
  const newDay = state.time.day + 1;
  const next: GameState = {
    ...state,
    needs,
    time: { day: newDay, minutes: TIME_CONFIG.dayStartMinute },
    daily: emptyDailyCounters(newDay),
    dailyQuests: { day: newDay, quests: generateDailyQuests(newDay, state.createdAt) },
    flags: { ...state.flags, bedtimeReminded: false },
  };
  return { state: next, summary: { hours: Math.round(hours * 10) / 10, collapsed, wellRested, newDay } };
}

export const dayProgress = (minutes: number) => (minutes - TIME_CONFIG.dayStartMinute) / (16 * 60);
