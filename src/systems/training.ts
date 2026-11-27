/**
 * Training: Lastenauswahl, Satzkosten, XP-Berechnung, Statistiken und persönliche Rekorde.
 */
import { NEEDS_CONFIG, TRAINING_CONFIG } from '../config/balancing';
import { EXERCISE_MAP } from '../data/exercises';
import { getItem } from '../data/items';
import type { ExerciseDef, ExerciseStats, GameEvent, GameState, MuscleId, RecordEntry, Result, SetOutcome, SetResult, SkillId } from '../types/game';
import { applyNeedsDelta, needsXpMultiplier } from './needs';
import { addMuscleXp, addPlayerXp, addSkillXp } from './progression';
import { advanceTime } from './time';

export const emptyExerciseStats = (): ExerciseStats => ({
  bestLoad: 0,
  bestRepsAtBestLoad: 0,
  bestDistance: 0,
  totalReps: 0,
  totalSets: 0,
  sessions: 0,
  xpEarned: 0,
});

export function isLoadUnlocked(state: GameState, ex: ExerciseDef, loadIndex: number): boolean {
  const load = ex.loads[loadIndex];
  return Boolean(load) && state.skills[ex.skill].level >= load.requiredLevel;
}

/** Summe aller Ausrüstungsboni. */
export function equipmentBonus(state: GameState): { skillXp: Partial<Record<SkillId, number>>; energyCost: number; jogSpeed: number } {
  const out = { skillXp: {} as Partial<Record<SkillId, number>>, energyCost: 0, jogSpeed: 0 };
  for (const itemId of Object.values(state.equipment)) {
    const b = itemId ? getItem(itemId)?.equipment?.bonus : undefined;
    if (!b) continue;
    out.energyCost += b.energyCost ?? 0;
    out.jogSpeed += b.jogSpeed ?? 0;
    for (const [k, v] of Object.entries(b.skillXp ?? {})) out.skillXp[k as SkillId] = (out.skillXp[k as SkillId] ?? 0) + (v ?? 0);
  }
  if (state.player.appearance.shoes === 'runners') out.jogSpeed += 0.1;
  return out;
}

export function setCosts(state: GameState, ex: ExerciseDef): { energy: number; regeneration: number; satiety: number } {
  const reduce = 1 - Math.min(0.5, equipmentBonus(state).energyCost);
  return {
    energy: Math.round(ex.energyCostPerSet * reduce),
    regeneration: ex.regenerationCostPerSet,
    satiety: ex.satietyCostPerSet,
  };
}

export function canStartSet(state: GameState, exerciseId: string, loadIndex: number): { ok: true } | { ok: false; error: string } {
  const ex = EXERCISE_MAP[exerciseId];
  if (!ex) return { ok: false, error: 'Unbekannte Übung.' };
  if (!isLoadUnlocked(state, ex, loadIndex)) return { ok: false, error: 'Diese Last ist noch nicht freigeschaltet.' };
  const c = setCosts(state, ex);
  if (state.needs.energy < NEEDS_CONFIG.minEnergyForTraining || state.needs.energy < c.energy)
    return { ok: false, error: 'Du bist zu erschöpft. Iss etwas oder ruh dich aus.' };
  if (state.needs.regeneration < c.regeneration) return { ok: false, error: 'Deine Muskeln brauchen Erholung. Schlaf, Dehnen oder eine Pause helfen.' };
  return { ok: true };
}

/** Zieht die Satzkosten VOR dem Minigame ab (Abbrechen bringt also keinen Vorteil). */
export function beginSet(state: GameState, exerciseId: string, loadIndex: number): Result {
  const check = canStartSet(state, exerciseId, loadIndex);
  if (!check.ok) return check;
  const ex = EXERCISE_MAP[exerciseId];
  const c = setCosts(state, ex);
  const needs = applyNeedsDelta(state.needs, { energy: -c.energy, regeneration: -c.regeneration, satiety: -c.satiety });
  const count = (state.daily.setsByExercise[exerciseId] ?? 0) + 1;
  return {
    ok: true,
    state: { ...state, needs, daily: { ...state.daily, setsByExercise: { ...state.daily.setsByExercise, [exerciseId]: count } } },
    events: [],
  };
}

export function diminishingMultiplier(setNumberToday: number): number {
  let m = 1;
  for (const step of TRAINING_CONFIG.diminishing) if (setNumberToday >= step.fromSet) m = step.multiplier;
  return m;
}

/** Wertet einen gespielten Satz aus. Muss nach beginSet aufgerufen werden. */
export function completeSet(state: GameState, result: SetResult): { state: GameState; outcome: SetOutcome; events: GameEvent[] } | { error: string } {
  const ex = EXERCISE_MAP[result.exerciseId];
  if (!ex || !ex.loads[result.loadIndex]) return { error: 'Ungültiges Trainingsergebnis.' };
  const reps = Math.max(0, Math.min(ex.repsPerSet, Math.floor(result.reps)));
  const perfect = Math.max(0, Math.min(reps, Math.floor(result.perfect)));
  const load = ex.loads[result.loadIndex].value;
  const successful = !result.aborted && reps >= Math.ceil(ex.repsPerSet * TRAINING_CONFIG.successfulSetRatio);
  const setNo = state.daily.setsByExercise[ex.id] ?? 1;
  const notes: string[] = [];

  const dim = diminishingMultiplier(setNo);
  if (dim < 1) notes.push(dim <= 0.1 ? 'Übertraining: nur noch 10 % XP' : 'Ermüdung: 50 % XP');
  const needsMult = needsXpMultiplier(state.needs);
  notes.push(...needsMult.notes);
  const loadMult = 1 + result.loadIndex * TRAINING_CONFIG.loadXpBonusPerStep;
  const bonus = equipmentBonus(state);
  const skillBonus = 1 + (bonus.skillXp[ex.skill] ?? 0);
  const repUnits = reps + perfect * TRAINING_CONFIG.perfectBonus;
  const mult = dim * needsMult.multiplier * loadMult;

  const xp = Math.round(repUnits * ex.xpPerRep * mult);
  const skillXp = Math.round(repUnits * ex.skillXpPerRep * mult * skillBonus);
  const muscleBase = repUnits * ex.muscleXpPerRep * mult;

  let next = state;
  next = addPlayerXp(next, xp).state;
  next = addSkillXp(next, ex.skill, skillXp).state;
  for (const [m, share] of Object.entries(ex.muscles)) next = addMuscleXp(next, m as MuscleId, Math.round(muscleBase * (share ?? 0)));
  next = advanceTime(next, ex.minutesPerSet);

  // Statistiken & Rekorde
  const prev = state.stats.byExercise[ex.id] ?? emptyExerciseStats();
  const s: ExerciseStats = {
    ...prev,
    totalReps: prev.totalReps + reps,
    totalSets: prev.totalSets + 1,
    xpEarned: prev.xpEarned + xp,
  };
  const day = state.time.day;
  const newRecords: RecordEntry[] = [];
  const events: GameEvent[] = [{ type: 'training_set_completed', exerciseId: ex.id, reps, successful, perfect }];
  let improved = false;
  if (ex.minigame === 'endurance') {
    const dist = Math.max(0, Math.round(result.distance ?? 0));
    if (successful && dist > prev.bestDistance) {
      s.bestDistance = dist;
      newRecords.push({ exerciseId: ex.id, kind: 'distance', value: dist, day });
      if (prev.bestDistance > 0) improved = true;
    }
    if (successful && load > prev.bestLoad) {
      s.bestLoad = load;
      s.bestRepsAtBestLoad = reps;
      newRecords.push({ exerciseId: ex.id, kind: 'load', value: load, day });
      if (prev.bestLoad > 0) improved = true;
    }
  } else if (successful) {
    if (load > prev.bestLoad) {
      s.bestLoad = load;
      s.bestRepsAtBestLoad = reps;
      newRecords.push({ exerciseId: ex.id, kind: 'load', value: load, day });
      if (prev.bestLoad > 0) improved = true;
    } else if (load === prev.bestLoad && reps > prev.bestRepsAtBestLoad) {
      s.bestRepsAtBestLoad = reps;
      newRecords.push({ exerciseId: ex.id, kind: 'reps', value: reps, day });
      improved = true;
    }
  }
  if (improved) events.push({ type: 'record_improved', exerciseId: ex.id });

  next = {
    ...next,
    stats: {
      ...next.stats,
      byExercise: { ...next.stats.byExercise, [ex.id]: s },
      totalSets: next.stats.totalSets + 1,
      totalReps: next.stats.totalReps + reps,
      totalXp: next.stats.totalXp + xp,
      records: [...next.stats.records, ...newRecords].slice(-50),
    },
  };

  return { state: next, outcome: { result: { ...result, reps, perfect }, xp, skillXp, successful, newRecords, notes }, events };
}

/** Beendet eine Trainingseinheit. Zählt nur, wenn mindestens ein Satz erfolgreich war. */
export function finishSession(state: GameState, exerciseId: string, successfulSets: number, setsDone: number): Result {
  const ex = EXERCISE_MAP[exerciseId];
  if (!ex) return { ok: false, error: 'Unbekannte Übung.' };
  if (successfulSets < 1) return { ok: true, state, events: [] };
  const prev = state.stats.byExercise[exerciseId] ?? emptyExerciseStats();
  return {
    ok: true,
    state: {
      ...state,
      needs: applyNeedsDelta(state.needs, { wellbeing: 3 }),
      stats: {
        ...state.stats,
        totalSessions: state.stats.totalSessions + 1,
        byExercise: { ...state.stats.byExercise, [exerciseId]: { ...prev, sessions: prev.sessions + 1 } },
      },
    },
    events: [{ type: 'training_session_completed', exerciseId, sets: setsDone }],
  };
}

/** Schwierigkeitsparameter für die Minigames abhängig von Last, Skill und Energie. */
export function minigameDifficulty(state: GameState, exerciseId: string, loadIndex: number) {
  const ex = EXERCISE_MAP[exerciseId];
  const loadFactor = ex ? loadIndex / Math.max(1, ex.loads.length - 1) : 0;
  const skill = ex ? state.skills[ex.skill].level : 1;
  const skillEase = Math.min(0.3, (skill - 1) * 0.02);
  const tired = state.needs.energy < 30 ? 0.15 : 0;
  return {
    /** 0 (leicht) … 1 (schwer) */
    intensity: Math.max(0, Math.min(1, 0.15 + loadFactor * 0.75 + tired - skillEase)),
    staminaBonus: ex?.skill === 'endurance' ? Math.min(0.5, (skill - 1) * 0.04) : 0,
  };
}
