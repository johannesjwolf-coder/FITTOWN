/**
 * Erzeugt einen neuen Spielstand.
 */
import { ECONOMY_CONFIG, NEEDS_CONFIG, TIME_CONFIG } from '../config/balancing';
import { sanitizeAppearance } from '../data/appearance';
import { START_INVENTORY } from '../data/items';
import { spawnPosition } from '../data/maps';
import { NPCS } from '../data/npcs';
import { MUSCLE_IDS, SKILL_IDS } from '../data/exercises';
import type { Appearance, GameState, LifetimeStats, MuscleId, Progress, SkillId } from '../types/game';
import { addAll, createInventory } from './inventory';
import { emptyNpcState } from './npcs';
import { generateDailyQuests, initQuests } from './quests';
import { emptyDailyCounters } from './time';

export const SAVE_VERSION = 2;

export function createNewGame(name: string, appearance: Appearance, now: Date = new Date()): GameState {
  const createdAt = now.toISOString();
  const start = spawnPosition('home', 'start');
  const inv = addAll(createInventory(), START_INVENTORY);
  const cleanName = name.trim().slice(0, 16) || 'Alex';
  return {
    version: SAVE_VERSION,
    createdAt,
    player: { name: cleanName, appearance: sanitizeAppearance(appearance), level: 1, xp: 0, coins: ECONOMY_CONFIG.startCoins },
    time: { day: 1, minutes: TIME_CONFIG.dayStartMinute },
    world: { mapId: 'home', x: start.x, y: start.y, facing: start.facing },
    needs: { ...NEEDS_CONFIG.start },
    skills: Object.fromEntries(SKILL_IDS.map((s) => [s, { level: 1, xp: 0 }])) as Record<SkillId, Progress>,
    muscles: Object.fromEntries(MUSCLE_IDS.map((m) => [m, { level: 1, xp: 0 }])) as Record<MuscleId, Progress>,
    inventory: inv.ok ? inv.inventory : createInventory(),
    equipment: {},
    stats: {
      byExercise: {},
      totalSessions: 0,
      totalSets: 0,
      totalReps: 0,
      totalXp: 0,
      records: [],
      jogging: { laps: 0, runs: 0, bestLapSeconds: 0, mostLapsInRun: 0, distance: 0 },
    },
    quests: initQuests(),
    dailyQuests: { day: 1, quests: generateDailyQuests(1, createdAt) },
    daily: emptyDailyCounters(1),
    npcs: Object.fromEntries(NPCS.map((n) => [n.id, emptyNpcState()])),
    unlocks: ['title:rookie'],
    flags: {},
    lifetime: emptyLifetime(),
    career: { claimedMilestones: [], prestige: 0 },
    achievements: {},
    selectedTitle: null,
    visitedPlaces: [],
    waypoints: [],
    navTarget: null,
  };
}

export function emptyLifetime(): LifetimeStats {
  return {
    mealsCooked: 0,
    recipesCooked: [],
    mealsEaten: 0,
    shifts: 0,
    perfectShifts: 0,
    coinsEarned: 0,
    coinsSpent: 0,
    itemsBought: 0,
    stretches: 0,
    benchRests: 0,
    questsClaimed: 0,
    dailyQuestsClaimed: 0,
    npcsTalked: 0,
    daysPlayed: 1,
    walkedMeters: 0,
    naps: 0,
    sleeps: 0,
    perfectReps: 0,
    emotesUsed: 0,
    animalsPetted: 0,
  };
}
