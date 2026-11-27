/**
 * Road to Legend: Kennzahlen, Karrierestufe, Meilensteine, Prestige und Titel.
 * Rein funktional – berechnet alles aus dem Spielstand.
 */
import { CAREER_PATHS, CAREER_TIERS, MILESTONES, MILESTONE_MAP, PRESTIGE_CONFIG, type CareerMetric, type CareerPathId, type CareerReward, type CareerTier, type Milestone, type Requirement } from '../data/career';
import { DISCOVERABLE_PLACES } from '../data/places';
import { MUSCLE_IDS } from '../data/exercises';
import { TITLE_MAP } from '../data/achievements';
import type { GameEvent, GameState, Result } from '../types/game';
import { addPlayerXp } from './progression';

export function careerMetric(g: GameState, metric: CareerMetric): number {
  const ex = g.stats.byExercise;
  const l = g.lifetime;
  switch (metric) {
    case 'level':
      return g.player.level;
    case 'totalSets':
      return g.stats.totalSets;
    case 'totalReps':
      return g.stats.totalReps;
    case 'perfectReps':
      return l.perfectReps;
    case 'bestBench':
      return ex.bench_press?.bestLoad ?? 0;
    case 'bestLat':
      return ex.lat_pulldown?.bestLoad ?? 0;
    case 'bestCurl':
      return ex.bicep_curls?.bestLoad ?? 0;
    case 'strengthLevel':
      return g.skills.strength.level;
    case 'enduranceLevel':
      return g.skills.endurance.level;
    case 'mobilityLevel':
      return g.skills.mobility.level;
    case 'cookingLevel':
      return g.skills.cooking.level;
    case 'upperBodyLevel': {
      const ids = ['chest', 'back', 'shoulders', 'biceps', 'triceps'] as const;
      return Math.floor(ids.reduce((s, id) => s + g.muscles[id].level, 0) / ids.length);
    }
    case 'minMuscleLevel':
      return Math.min(...MUSCLE_IDS.map((m) => g.muscles[m].level));
    case 'laps':
      return g.stats.jogging.laps;
    case 'jogDistance':
      return g.stats.jogging.distance;
    case 'bestLapSeconds':
      return g.stats.jogging.bestLapSeconds;
    case 'mostLapsInRun':
      return g.stats.jogging.mostLapsInRun;
    case 'treadmillDistance':
      return ex.treadmill?.bestDistance ?? 0;
    case 'distinctExercises':
      return Object.values(ex).filter((s) => s.totalSets > 0).length;
    case 'sessions':
      return g.stats.totalSessions;
    case 'stretches':
      return l.stretches;
    case 'benchRests':
      return l.benchRests;
    case 'mealsCooked':
      return l.mealsCooked;
    case 'distinctRecipes':
      return l.recipesCooked.length;
    case 'mealsEaten':
      return l.mealsEaten;
    case 'questsClaimed':
      return l.questsClaimed + l.dailyQuestsClaimed;
    case 'placesVisited':
      return g.visitedPlaces.filter((p) => DISCOVERABLE_PLACES.some((d) => d.id === p)).length;
    case 'npcsTalked':
      return l.npcsTalked;
    case 'daysPlayed':
      return l.daysPlayed;
    case 'coinsEarned':
      return l.coinsEarned;
    case 'coinsHeld':
      return g.player.coins;
    case 'shifts':
      return l.shifts;
    case 'perfectShifts':
      return l.perfectShifts;
    case 'itemsBought':
      return l.itemsBought;
    case 'walkedKm':
      return Math.floor(l.walkedMeters / 1000);
    case 'achievements':
      return Object.keys(g.achievements).length;
    case 'animalsPetted':
      return l.animalsPetted;
    case 'milestones':
      return g.career.claimedMilestones.length;
  }
}

export function requirementMet(g: GameState, r: Requirement): boolean {
  const v = careerMetric(g, r.metric);
  if (r.op === '<=') return v > 0 && v <= r.value;
  return v >= r.value;
}

/** Fortschritt 0…1 einer Anforderung (für Balken). */
export function requirementProgress(g: GameState, r: Requirement): number {
  const v = careerMetric(g, r.metric);
  if (r.op === '<=') return v <= 0 ? 0 : Math.min(1, r.value / v);
  return Math.min(1, v / Math.max(1, r.value));
}

export const milestoneReady = (g: GameState, m: Milestone) => !g.career.claimedMilestones.includes(m.id) && m.requirements.every((r) => requirementMet(g, r));

/** Meilensteine, die erfüllt, aber noch nicht abgeholt sind. Innerhalb eines Pfads nur der nächste Schritt. */
export function claimableMilestones(g: GameState): Milestone[] {
  return MILESTONES.filter((m) => {
    if (!milestoneReady(g, m)) return false;
    const prev = MILESTONES.find((x) => x.path === m.path && x.step === m.step - 1);
    return !prev || g.career.claimedMilestones.includes(prev.id);
  });
}

export function pathProgress(g: GameState, path: CareerPathId): { claimed: number; total: number; next: Milestone | null } {
  const list = MILESTONES.filter((m) => m.path === path).sort((a, b) => a.step - b.step);
  const claimed = list.filter((m) => g.career.claimedMilestones.includes(m.id)).length;
  return { claimed, total: list.length, next: list.find((m) => !g.career.claimedMilestones.includes(m.id)) ?? null };
}

/** Karrierestufe: Level UND Meilensteine aus mehreren Pfaden müssen passen. */
export function careerTier(g: GameState): CareerTier {
  const claimed = g.career.claimedMilestones;
  const paths = new Set(claimed.map((id) => MILESTONE_MAP[id]?.path).filter(Boolean));
  let tier = CAREER_TIERS[0];
  for (const t of CAREER_TIERS) if (g.player.level >= t.minLevel && claimed.length >= t.milestones && paths.size >= t.distinctPaths) tier = t;
  return tier;
}

/** Nächste Stufe und was dafür noch fehlt. */
export function nextTierInfo(g: GameState): { tier: CareerTier; missing: string[] } | null {
  const cur = careerTier(g);
  const idx = CAREER_TIERS.findIndex((t) => t.id === cur.id);
  const next = CAREER_TIERS[idx + 1];
  if (!next) return null;
  const missing: string[] = [];
  const claimed = g.career.claimedMilestones;
  const paths = new Set(claimed.map((id) => MILESTONE_MAP[id]?.path).filter(Boolean));
  if (g.player.level < next.minLevel) missing.push(`Level ${next.minLevel} (aktuell ${g.player.level})`);
  if (claimed.length < next.milestones) missing.push(`${next.milestones} Meilensteine (aktuell ${claimed.length})`);
  if (paths.size < next.distinctPaths) missing.push(`Meilensteine aus ${next.distinctPaths} Pfaden (aktuell ${paths.size})`);
  return { tier: next, missing };
}

function applyReward(g: GameState, reward: CareerReward): GameState {
  let next = g;
  if (reward.coins) next = { ...next, player: { ...next.player, coins: next.player.coins + reward.coins } };
  if (reward.unlocks?.length) next = { ...next, unlocks: [...new Set([...next.unlocks, ...reward.unlocks])] };
  if (reward.xp) next = addPlayerXp(next, reward.xp).state;
  return next;
}

export function claimMilestone(g: GameState, id: string): Result {
  const m = MILESTONE_MAP[id];
  if (!m) return { ok: false, error: 'Unbekannter Meilenstein.' };
  if (g.career.claimedMilestones.includes(id)) return { ok: false, error: 'Bereits abgeholt.' };
  if (!claimableMilestones(g).some((x) => x.id === id)) return { ok: false, error: 'Dieser Meilenstein ist noch nicht erreicht.' };
  let next: GameState = { ...g, career: { ...g.career, claimedMilestones: [...g.career.claimedMilestones, id] } };
  next = applyReward(next, m.reward);
  const events: GameEvent[] = [{ type: 'milestone_claimed', milestoneId: id }];
  return { ok: true, state: next, events, message: `Meilenstein „${m.title}“ abgeschlossen!` };
}

/**
 * Prüft Rangaufstiege und vergibt Stufenbelohnungen genau einmal (Marker `tier:<id>` in unlocks).
 * Liefert die neu erreichten Stufen.
 */
export function grantTierRewards(g: GameState): { state: GameState; newTiers: CareerTier[] } {
  const current = careerTier(g);
  const idx = CAREER_TIERS.findIndex((t) => t.id === current.id);
  let next = g;
  const newTiers: CareerTier[] = [];
  for (let i = 0; i <= idx; i++) {
    const t = CAREER_TIERS[i];
    const marker = `tier:${t.id}`;
    if (next.unlocks.includes(marker)) continue;
    next = applyReward({ ...next, unlocks: [...next.unlocks, marker] }, t.reward);
    if (i > 0) newTiers.push(t);
  }
  return { state: next, newTiers };
}

export function canPrestige(g: GameState): { ok: boolean; reason?: string } {
  if (g.career.prestige >= PRESTIGE_CONFIG.maxPrestige) return { ok: false, reason: 'Maximale Prestige-Stufe erreicht.' };
  if (careerTier(g).id !== 'legend') return { ok: false, reason: 'Erreiche zuerst die Karrierestufe Legend.' };
  const need = PRESTIGE_CONFIG.minLevel + g.career.prestige * PRESTIGE_CONFIG.levelsPerPrestige;
  if (g.player.level < need) return { ok: false, reason: `Benötigt Level ${need}.` };
  return { ok: true };
}

/** Freiwillige Prestige-Stufe: rein kosmetisch, Fortschritt bleibt vollständig erhalten. */
export function prestige(g: GameState): Result {
  const c = canPrestige(g);
  if (!c.ok) return { ok: false, error: c.reason ?? 'Nicht möglich.' };
  const level = g.career.prestige + 1;
  let next: GameState = { ...g, career: { ...g.career, prestige: level } };
  for (const r of PRESTIGE_CONFIG.rewards) if (r.prestige === level) next = applyReward(next, { unlocks: [...r.unlocks] });
  return { ok: true, state: next, events: [], message: `Prestige ${level} erreicht!` };
}

/** Freigeschaltete Titel (aus Unlock-Keys). */
export const unlockedTitles = (g: GameState) => g.unlocks.filter((u) => u.startsWith('title:')).map((u) => u.slice(6)).filter((id) => TITLE_MAP[id]);

export function selectTitle(g: GameState, titleId: string | null): Result {
  if (titleId && !g.unlocks.includes(`title:${titleId}`)) return { ok: false, error: 'Dieser Titel ist noch nicht freigeschaltet.' };
  return { ok: true, state: { ...g, selectedTitle: titleId }, events: [], message: titleId ? `Titel „${TITLE_MAP[titleId]?.name}“ ausgewählt.` : 'Titel entfernt.' };
}

export const CAREER_PATH_IDS = CAREER_PATHS.map((p) => p.id);
