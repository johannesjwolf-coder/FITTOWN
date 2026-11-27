/**
 * Kleine Alltagsaktivitäten: Nickerchen, Parkbank, Dehnen, Wasser, Fernsehen, Joggen.
 */
import { ACTIVITY_CONFIG, JOG_CONFIG } from '../config/balancing';
import type { GameEvent, GameState, RecordEntry, Result } from '../types/game';
import { applyNeedsDelta } from './needs';
import { addMuscleXp, addPlayerXp, addSkillXp } from './progression';
import { advanceTime } from './time';

export function takeNap(state: GameState): Result {
  const cfg = ACTIVITY_CONFIG.nap;
  let next = advanceTime(state, cfg.minutes);
  next = { ...next, needs: applyNeedsDelta(next.needs, cfg.effects) };
  return { ok: true, state: next, events: [{ type: 'napped' }], message: 'Du hast ein erholsames Nickerchen gemacht.' };
}

export function restOnBench(state: GameState, inPark: boolean): Result {
  const cfg = ACTIVITY_CONFIG.benchRest;
  if (state.daily.benchRests >= cfg.maxPerDay) {
    const next = advanceTime(state, cfg.minutes, { inPark });
    return { ok: true, state: next, events: [], message: 'Du sitzt eine Weile und schaust den Leuten zu.' };
  }
  let next = advanceTime(state, cfg.minutes, { inPark });
  next = { ...next, needs: applyNeedsDelta(next.needs, cfg.effects), daily: { ...next.daily, benchRests: next.daily.benchRests + 1 } };
  return { ok: true, state: next, events: [{ type: 'bench_rested' }], message: 'Eine kleine Pause tut gut. Du fühlst dich erholt.' };
}

export function stretch(state: GameState, inPark: boolean): Result {
  const cfg = ACTIVITY_CONFIG.stretch;
  if (state.needs.energy < 3) return { ok: false, error: 'Du bist zu müde zum Dehnen.' };
  const rewarded = state.daily.stretches < cfg.maxRewardedPerDay;
  let next = advanceTime(state, cfg.minutes, { inPark });
  next = { ...next, needs: applyNeedsDelta(next.needs, cfg.effects), daily: { ...next.daily, stretches: next.daily.stretches + 1 } };
  if (rewarded) {
    next = addSkillXp(next, 'mobility', cfg.mobilityXp).state;
    next = addPlayerXp(next, cfg.xp).state;
    next = addMuscleXp(next, 'core', 3);
  }
  return {
    ok: true,
    state: next,
    events: [{ type: 'stretched' }],
    message: rewarded ? `Du dehnst dich ausgiebig. +${cfg.mobilityXp} Beweglichkeit-XP` : 'Du dehnst dich. (Heute keine weitere XP)',
  };
}

export function drinkWater(state: GameState): Result {
  const cfg = ACTIVITY_CONFIG.water;
  if (state.daily.waterDrinks >= cfg.maxPerDay) return { ok: false, error: 'Du hast heute schon genug getrunken.' };
  let next = advanceTime(state, cfg.minutes);
  next = { ...next, needs: applyNeedsDelta(next.needs, cfg.effects), daily: { ...next.daily, waterDrinks: next.daily.waterDrinks + 1 } };
  return { ok: true, state: next, events: [], message: 'Ein Becher kühles Wasser. Erfrischend!' };
}

export function watchTv(state: GameState): Result {
  const cfg = ACTIVITY_CONFIG.tv;
  const fresh = state.daily.tvWatched < 2;
  let next = advanceTime(state, cfg.minutes);
  next = {
    ...next,
    needs: applyNeedsDelta(next.needs, fresh ? cfg.effects : { energy: 1 }),
    daily: { ...next.daily, tvWatched: next.daily.tvWatched + 1 },
  };
  return { ok: true, state: next, events: [], message: fresh ? 'Eine Folge Kochshow. Gemütlich!' : 'Nur noch Wiederholungen im Programm…' };
}

export function canJog(state: GameState): { ok: true } | { ok: false; error: string } {
  if (state.needs.energy < JOG_CONFIG.minEnergy) return { ok: false, error: 'Du bist zu erschöpft zum Joggen.' };
  return { ok: true };
}

/** Wertet eine gelaufene Runde aus. */
export function completeLap(state: GameState, seconds: number): Result {
  const fullXp = state.daily.laps < JOG_CONFIG.fullXpLapsPerDay;
  const m = fullXp ? 1 : JOG_CONFIG.reducedMultiplier;
  let next = advanceTime(state, JOG_CONFIG.lapMinutes, { inPark: true });
  next = { ...next, needs: applyNeedsDelta(next.needs, JOG_CONFIG.lapEffects), daily: { ...next.daily, laps: next.daily.laps + 1 } };
  next = addPlayerXp(next, Math.round(JOG_CONFIG.lapXp * m)).state;
  next = addSkillXp(next, 'endurance', Math.round(JOG_CONFIG.lapEnduranceXp * m)).state;
  next = addSkillXp(next, 'mobility', Math.round(JOG_CONFIG.lapMobilityXp * m)).state;
  next = addMuscleXp(next, 'legs', Math.round(JOG_CONFIG.lapLegsXp * m));
  next = addMuscleXp(next, 'core', Math.round(JOG_CONFIG.lapCoreXp * m));
  const j = next.stats.jogging;
  const events: GameEvent[] = [{ type: 'jog_lap_completed', seconds }];
  const records: RecordEntry[] = [];
  const secs = Math.round(seconds * 10) / 10;
  let bestLapSeconds = j.bestLapSeconds;
  if (j.bestLapSeconds === 0 || secs < j.bestLapSeconds) {
    if (j.bestLapSeconds > 0) events.push({ type: 'record_improved', exerciseId: 'jogging' });
    bestLapSeconds = secs;
    records.push({ exerciseId: 'jogging', kind: 'lap', value: secs, day: state.time.day });
  }
  next = {
    ...next,
    stats: {
      ...next.stats,
      jogging: { ...j, laps: j.laps + 1, bestLapSeconds, distance: j.distance + JOG_CONFIG.lapDistanceMeters },
      records: [...next.stats.records, ...records].slice(-50),
    },
  };
  return {
    ok: true,
    state: next,
    events,
    message: fullXp ? `Runde geschafft! (${secs.toFixed(1)} s)` : `Runde geschafft (${secs.toFixed(1)} s) – deine Beine sind müde, weniger XP.`,
  };
}

/** Beendet einen Lauf (Statistik "meiste Runden"). */
export function finishRun(state: GameState, laps: number): Result {
  if (laps <= 0) return { ok: true, state, events: [] };
  const j = state.stats.jogging;
  const events: GameEvent[] = [];
  let records = state.stats.records;
  let most = j.mostLapsInRun;
  if (laps > j.mostLapsInRun) {
    if (j.mostLapsInRun > 0) events.push({ type: 'record_improved', exerciseId: 'jogging' });
    most = laps;
    records = [...records, { exerciseId: 'jogging', kind: 'laps' as const, value: laps, day: state.time.day }].slice(-50);
  }
  return {
    ok: true,
    state: { ...state, stats: { ...state.stats, records, jogging: { ...j, runs: j.runs + 1, mostLapsInRun: most } } },
    events,
  };
}
