/**
 * Achievements: automatische Freischaltung inkl. Belohnung (genau einmal).
 */
import { ACHIEVEMENTS, type AchievementDef } from '../data/achievements';
import type { OnlineCounters } from '../online/types';
import type { GameEvent, GameState } from '../types/game';
import { requirementMet } from './career';

export function achievementMet(g: GameState, a: AchievementDef, online: OnlineCounters | null): boolean {
  if (a.online) return Boolean(online) && (online![a.online.metric] ?? 0) >= a.online.value;
  return (a.requirements ?? []).every((r) => requirementMet(g, r));
}

/** Schaltet alle neu erfüllten Achievements frei. */
export function unlockAchievements(g: GameState, online: OnlineCounters | null = null): { state: GameState; unlocked: AchievementDef[]; events: GameEvent[] } {
  let next = g;
  const unlocked: AchievementDef[] = [];
  // Mehrere Durchläufe, damit z. B. "Sammler" (20 Achievements) im selben Schritt greifen kann.
  for (let pass = 0; pass < 3; pass++) {
    let any = false;
    for (const a of ACHIEVEMENTS) {
      if (next.achievements[a.id] !== undefined) continue;
      if (!achievementMet(next, a, online)) continue;
      any = true;
      unlocked.push(a);
      next = {
        ...next,
        achievements: { ...next.achievements, [a.id]: next.time.day },
        player: { ...next.player, coins: next.player.coins + (a.reward.coins ?? 0) },
        unlocks: [...new Set([...next.unlocks, ...(a.reward.unlocks ?? [])])],
      };
    }
    if (!any) break;
  }
  return { state: next, unlocked, events: unlocked.map((a) => ({ type: 'achievement_unlocked', achievementId: a.id }) as GameEvent) };
}
