/**
 * Level-, Fähigkeits- und Muskelprogression.
 */
import { ECONOMY_CONFIG, PROGRESSION_CONFIG } from '../config/balancing';
import type { GameState, MuscleId, Progress, SkillId } from '../types/game';
import { applyNeedsDelta } from './needs';

export interface Curve {
  base: number;
  exponent: number;
  /** Wenn gesetzt: base + factor * (level-1)^exponent, sonst base * level^exponent. */
  factor?: number;
}

export const xpToNext = (level: number, curve: Curve = PROGRESSION_CONFIG.levelCurve) =>
  curve.factor !== undefined
    ? Math.round(curve.base + curve.factor * Math.pow(Math.max(0, level - 1), curve.exponent))
    : Math.round(curve.base * Math.pow(level, curve.exponent));

/** Gesamte XP, die man für `level` benötigt (ab Level 1). */
export function totalXpForLevel(level: number, curve: Curve = PROGRESSION_CONFIG.levelCurve): number {
  let sum = 0;
  for (let l = 1; l < level; l++) sum += xpToNext(l, curve);
  return sum;
}

/** Addiert XP auf einen Fortschritt und löst beliebig viele Level-ups aus. */
export function addProgressXp(p: Progress, amount: number, curve: Curve, maxLevel: number): { progress: Progress; gained: number } {
  let level = p.level;
  let xp = p.xp + Math.max(0, Math.round(amount));
  let gained = 0;
  while (level < maxLevel && xp >= xpToNext(level, curve)) {
    xp -= xpToNext(level, curve);
    level++;
    gained++;
  }
  if (level >= maxLevel) xp = 0;
  return { progress: { level, xp }, gained };
}

export interface LevelReward {
  coins: number;
  unlocks: string[];
  text: string[];
}

/** Belohnung beim Erreichen eines Charakterlevels. */
export function levelReward(level: number): LevelReward {
  const unlocks: string[] = [];
  const text: string[] = [];
  const coins = level * ECONOMY_CONFIG.levelUpCoinsPerLevel;
  text.push(`+${coins} Coins`);
  if (level === 3) {
    unlocks.push('style:wristband');
    text.push('Neues Accessoire: Schweissband');
  }
  if (level % 5 === 0) text.push('Wohlbefinden-Boost!');
  return { coins, unlocks, text };
}

export interface PlayerXpResult {
  state: GameState;
  levelsGained: number;
  rewards: LevelReward[];
}

export function addPlayerXp(state: GameState, amount: number): PlayerXpResult {
  const { progress, gained } = addProgressXp(
    { level: state.player.level, xp: state.player.xp },
    amount,
    PROGRESSION_CONFIG.levelCurve,
    PROGRESSION_CONFIG.maxLevel,
  );
  let next: GameState = { ...state, player: { ...state.player, level: progress.level, xp: progress.xp } };
  const rewards: LevelReward[] = [];
  for (let l = state.player.level + 1; l <= progress.level; l++) {
    const r = levelReward(l);
    rewards.push(r);
    next = {
      ...next,
      player: { ...next.player, coins: next.player.coins + r.coins },
      unlocks: [...new Set([...next.unlocks, ...r.unlocks])],
      needs: applyNeedsDelta(next.needs, { wellbeing: l % 5 === 0 ? 20 : 8 }),
    };
  }
  return { state: next, levelsGained: gained, rewards };
}

export function addSkillXp(state: GameState, skill: SkillId, amount: number): { state: GameState; gained: number } {
  const { progress, gained } = addProgressXp(state.skills[skill], amount, PROGRESSION_CONFIG.skillCurve, PROGRESSION_CONFIG.maxSkillLevel);
  return { state: { ...state, skills: { ...state.skills, [skill]: progress } }, gained };
}

export function addMuscleXp(state: GameState, muscle: MuscleId, amount: number): GameState {
  const { progress } = addProgressXp(state.muscles[muscle], amount, PROGRESSION_CONFIG.muscleCurve, PROGRESSION_CONFIG.maxMuscleLevel);
  return { ...state, muscles: { ...state.muscles, [muscle]: progress } };
}

export const skillXpToNext = (level: number) => xpToNext(level, PROGRESSION_CONFIG.skillCurve);
export const muscleXpToNext = (level: number) => xpToNext(level, PROGRESSION_CONFIG.muscleCurve);

/** Multiplikator für Mahlzeiten-Effekte durch das Kochlevel. */
export function cookingMultiplier(state: GameState): number {
  const lvl = state.skills.cooking.level;
  return Math.min(PROGRESSION_CONFIG.cookingEffectMax, 1 + (lvl - 1) * PROGRESSION_CONFIG.cookingEffectPerLevel);
}
