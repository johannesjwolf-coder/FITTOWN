/**
 * Road to Legend: Karrierestufen, Karrierepfade und Meilensteine (datengetrieben).
 * Ein höheres Level allein reicht nicht – jede Stufe verlangt zusätzlich Meilensteine aus mehreren Pfaden.
 */

export type CareerTierId = 'rookie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legend';
export type CareerPathId = 'strength' | 'endurance' | 'allround' | 'lifestyle' | 'entrepreneur';

/** Kennzahlen, die aus dem Spielstand berechnet werden (siehe systems/career.ts → careerMetric). */
export type CareerMetric =
  | 'level'
  | 'totalSets'
  | 'totalReps'
  | 'perfectReps'
  | 'bestBench'
  | 'bestLat'
  | 'bestCurl'
  | 'strengthLevel'
  | 'enduranceLevel'
  | 'mobilityLevel'
  | 'cookingLevel'
  | 'upperBodyLevel'
  | 'minMuscleLevel'
  | 'laps'
  | 'jogDistance'
  | 'bestLapSeconds'
  | 'mostLapsInRun'
  | 'treadmillDistance'
  | 'distinctExercises'
  | 'sessions'
  | 'stretches'
  | 'benchRests'
  | 'mealsCooked'
  | 'distinctRecipes'
  | 'mealsEaten'
  | 'questsClaimed'
  | 'placesVisited'
  | 'npcsTalked'
  | 'daysPlayed'
  | 'coinsEarned'
  | 'coinsHeld'
  | 'shifts'
  | 'perfectShifts'
  | 'itemsBought'
  | 'walkedKm'
  | 'achievements'
  | 'animalsPetted'
  | 'milestones';

export interface Requirement {
  metric: CareerMetric;
  /** '>=' (Standard) oder '<=' (z. B. Rundenzeit). Bei '<=' zählt 0 als "noch nicht erreicht". */
  op?: '>=' | '<=';
  value: number;
}

export interface CareerReward {
  coins?: number;
  xp?: number;
  /** Unlock-Keys: title:…, style:…, emote:…, trophy:… */
  unlocks?: string[];
}

export interface CareerTier {
  id: CareerTierId;
  name: string;
  minLevel: number;
  maxLevel: number | null;
  /** Benötigte abgeholte Meilensteine insgesamt … */
  milestones: number;
  /** … aus mindestens so vielen verschiedenen Pfaden. */
  distinctPaths: number;
  color: string;
  colorDark: string;
  badgeIcon: string;
  reward: CareerReward;
  perks: string[];
}

export const CAREER_TIERS: CareerTier[] = [
  {
    id: 'rookie',
    name: 'Rookie',
    minLevel: 1,
    maxLevel: 9,
    milestones: 0,
    distinctPaths: 0,
    color: '#9aa3ad',
    colorDark: '#5c6470',
    badgeIcon: 'badge_rookie',
    reward: { unlocks: ['title:rookie'] },
    perks: ['Alle Grundübungen', 'Startkleidung'],
  },
  {
    id: 'bronze',
    name: 'Bronze',
    minLevel: 10,
    maxLevel: 19,
    milestones: 2,
    distinctPaths: 2,
    color: '#c98a52',
    colorDark: '#8a5530',
    badgeIcon: 'badge_bronze',
    reward: { coins: 200, unlocks: ['title:bronze_athlete', 'style:jersey', 'emote:cheer'] },
    perks: ['Sporttrikot', 'Emote „Jubeln“', '200 Coins'],
  },
  {
    id: 'silver',
    name: 'Silber',
    minLevel: 20,
    maxLevel: 34,
    milestones: 6,
    distinctPaths: 3,
    color: '#c4cbd3',
    colorDark: '#7d8794',
    badgeIcon: 'badge_silver',
    reward: { coins: 400, unlocks: ['title:silver_athlete', 'style:tracksuit', 'style:track_pants'] },
    perks: ['Trainingsjacke & -hose', '400 Coins'],
  },
  {
    id: 'gold',
    name: 'Gold',
    minLevel: 35,
    maxLevel: 49,
    milestones: 11,
    distinctPaths: 4,
    color: '#f2c94c',
    colorDark: '#b58a1c',
    badgeIcon: 'badge_gold',
    reward: { coins: 700, unlocks: ['title:gold_athlete', 'style:sunglasses', 'trophy:gold'] },
    perks: ['Sonnenbrille', 'Goldpokal fürs Zuhause', '700 Coins'],
  },
  {
    id: 'platinum',
    name: 'Platin',
    minLevel: 50,
    maxLevel: 74,
    milestones: 17,
    distinctPaths: 5,
    color: '#8fd3d0',
    colorDark: '#3f8d8a',
    badgeIcon: 'badge_platinum',
    reward: { coins: 1000, unlocks: ['title:platinum_athlete', 'style:gold_sneakers'] },
    perks: ['Goldene Sneaker', '1000 Coins'],
  },
  {
    id: 'diamond',
    name: 'Diamant',
    minLevel: 75,
    maxLevel: 99,
    milestones: 23,
    distinctPaths: 5,
    color: '#8fb8e8',
    colorDark: '#4a6fa8',
    badgeIcon: 'badge_diamond',
    reward: { coins: 1500, unlocks: ['title:diamond_athlete', 'style:headphones', 'emote:dance'] },
    perks: ['Kopfhörer', 'Emote „Tanzen“', '1500 Coins'],
  },
  {
    id: 'legend',
    name: 'Legend',
    minLevel: 100,
    maxLevel: null,
    milestones: 28,
    distinctPaths: 5,
    color: '#e98fb0',
    colorDark: '#a0456a',
    badgeIcon: 'badge_legend',
    reward: { coins: 3000, unlocks: ['title:fittown_legend', 'style:legend_hoodie', 'style:laurel', 'trophy:legend'] },
    perks: ['Legenden-Hoodie', 'Lorbeerkranz', 'Titel „FitTown Legend“', 'Prestige freigeschaltet'],
  },
];

export const CAREER_TIER_MAP: Record<CareerTierId, CareerTier> = Object.fromEntries(CAREER_TIERS.map((t) => [t.id, t])) as Record<
  CareerTierId,
  CareerTier
>;

export interface CareerPath {
  id: CareerPathId;
  name: string;
  description: string;
  icon: string;
  color: string;
}

export const CAREER_PATHS: CareerPath[] = [
  { id: 'strength', name: 'Strength Athlete', description: 'Krafttraining, schwere Gewichte und saubere Wiederholungen.', icon: 'strength', color: '#d0573f' },
  { id: 'endurance', name: 'Endurance Athlete', description: 'Joggen, Laufband und lange Strecken.', icon: 'endurance', color: '#6fa8d6' },
  { id: 'allround', name: 'Allround Athlete', description: 'Abwechslung, Beweglichkeit und gute Regeneration.', icon: 'mobility', color: '#7cc4a0' },
  { id: 'lifestyle', name: 'Lifestyle Expert', description: 'Kochen, Alltag, Quests und Entdecken.', icon: 'cooking', color: '#e2b14a' },
  { id: 'entrepreneur', name: 'Entrepreneur', description: 'Jobs, Coins und – später – das eigene Fitnessstudio.', icon: 'coin', color: '#a08ac8' },
];

export interface Milestone {
  id: string;
  path: CareerPathId;
  /** Reihenfolge innerhalb des Pfads (1 = erster). */
  step: number;
  title: string;
  description: string;
  requirements: Requirement[];
  reward: CareerReward;
}

const m = (id: string, path: CareerPathId, step: number, title: string, description: string, requirements: Requirement[], reward: CareerReward): Milestone => ({
  id,
  path,
  step,
  title,
  description,
  requirements,
  reward,
});

export const MILESTONES: Milestone[] = [
  // ── Strength ──
  m('str_1', 'strength', 1, 'Erste Gewichte', 'Absolviere 10 Trainingssätze.', [{ metric: 'totalSets', value: 10 }], { coins: 40, xp: 60 }),
  m('str_2', 'strength', 2, 'Bank-Debüt', 'Drücke 40 kg beim Bankdrücken.', [{ metric: 'bestBench', value: 40 }], { coins: 60, xp: 100, unlocks: ['emote:flex'] }),
  m('str_3', 'strength', 3, 'Kraftpaket', 'Erreiche Kraft Level 5 und 150 Sätze insgesamt.', [{ metric: 'strengthLevel', value: 5 }, { metric: 'totalSets', value: 150 }], { coins: 120, xp: 250, unlocks: ['title:iron_beast'] }),
  m('str_4', 'strength', 4, 'Oberkörper-Profi', 'Bringe Brust, Rücken, Schultern, Bizeps und Trizeps im Schnitt auf Level 6.', [{ metric: 'upperBodyLevel', value: 6 }], { coins: 200, xp: 400 }),
  m('str_5', 'strength', 5, 'Schwergewicht', 'Drücke 70 kg beim Bankdrücken und ziehe 65 kg am Latzug.', [{ metric: 'bestBench', value: 70 }, { metric: 'bestLat', value: 65 }], { coins: 300, xp: 700, unlocks: ['title:gym_veteran'] }),
  m('str_6', 'strength', 6, 'Eiserne Disziplin', 'Erreiche Kraft Level 12 und 2000 perfekte Wiederholungen.', [{ metric: 'strengthLevel', value: 12 }, { metric: 'perfectReps', value: 2000 }], { coins: 600, xp: 1500, unlocks: ['title:iron_legend'] }),
  // ── Endurance ──
  m('end_1', 'endurance', 1, 'Erste Runden', 'Laufe 5 Runden im Park.', [{ metric: 'laps', value: 5 }], { coins: 40, xp: 60 }),
  m('end_2', 'endurance', 2, 'Läuferherz', 'Laufe insgesamt 10 km und schaffe 3 Runden in einem Lauf.', [{ metric: 'jogDistance', value: 10000 }, { metric: 'mostLapsInRun', value: 3 }], { coins: 80, xp: 120, unlocks: ['style:singlet'] }),
  m('end_3', 'endurance', 3, 'Morgenläufer', 'Erreiche Ausdauer Level 5 und eine Runde unter 22 Sekunden.', [{ metric: 'enduranceLevel', value: 5 }, { metric: 'bestLapSeconds', op: '<=', value: 22 }], { coins: 120, xp: 250, unlocks: ['title:morning_runner'] }),
  m('end_4', 'endurance', 4, 'Laufband-Kilometer', 'Schaffe 2,5 km in einem Laufband-Satz.', [{ metric: 'treadmillDistance', value: 2500 }], { coins: 200, xp: 400 }),
  m('end_5', 'endurance', 5, 'Halbmarathon', 'Laufe insgesamt 21 km und 8 Runden in einem Lauf.', [{ metric: 'jogDistance', value: 21100 }, { metric: 'mostLapsInRun', value: 8 }], { coins: 300, xp: 700, unlocks: ['title:marathon_master'] }),
  m('end_6', 'endurance', 6, 'Unermüdlich', 'Erreiche Ausdauer Level 12 und 100 km Laufstrecke.', [{ metric: 'enduranceLevel', value: 12 }, { metric: 'jogDistance', value: 100000 }], { coins: 600, xp: 1500, unlocks: ['title:endless_runner'] }),
  // ── Allround ──
  m('all_1', 'allround', 1, 'Neugierig', 'Probiere 3 verschiedene Übungen aus.', [{ metric: 'distinctExercises', value: 3 }], { coins: 40, xp: 60 }),
  m('all_2', 'allround', 2, 'Gut gedehnt', 'Dehne dich 10-mal und erreiche Beweglichkeit Level 3.', [{ metric: 'stretches', value: 10 }, { metric: 'mobilityLevel', value: 3 }], { coins: 80, xp: 120, unlocks: ['style:bandana'] }),
  m('all_3', 'allround', 3, 'Ausgeglichen', 'Bringe jede Muskelgruppe auf mindestens Level 3.', [{ metric: 'minMuscleLevel', value: 3 }], { coins: 120, xp: 250, unlocks: ['title:allrounder'] }),
  m('all_4', 'allround', 4, 'Rundum fit', 'Alle vier Übungen, Beweglichkeit 6 und 30 Trainingseinheiten.', [{ metric: 'distinctExercises', value: 4 }, { metric: 'mobilityLevel', value: 6 }, { metric: 'sessions', value: 30 }], { coins: 200, xp: 400 }),
  m('all_5', 'allround', 5, 'Erholungs-Profi', 'Ruhe dich 40-mal bewusst aus (Bank) und dehne dich 60-mal.', [{ metric: 'benchRests', value: 40 }, { metric: 'stretches', value: 60 }], { coins: 300, xp: 700 }),
  m('all_6', 'allround', 6, 'Zehnkämpfer', 'Jede Muskelgruppe Level 8, Beweglichkeit 10.', [{ metric: 'minMuscleLevel', value: 8 }, { metric: 'mobilityLevel', value: 10 }], { coins: 600, xp: 1500, unlocks: ['title:decathlete'] }),
  // ── Lifestyle ──
  m('life_1', 'lifestyle', 1, 'Hobbykoch', 'Koche 3 Mahlzeiten.', [{ metric: 'mealsCooked', value: 3 }], { coins: 40, xp: 60 }),
  m('life_2', 'lifestyle', 2, 'Stadtkenner', 'Entdecke 8 Orte und lerne 3 Bewohner kennen.', [{ metric: 'placesVisited', value: 8 }, { metric: 'npcsTalked', value: 3 }], { coins: 80, xp: 120, unlocks: ['title:city_explorer'] }),
  m('life_3', 'lifestyle', 3, 'Rezeptsammler', 'Koche alle 5 Rezepte mindestens einmal.', [{ metric: 'distinctRecipes', value: 5 }], { coins: 120, xp: 250, unlocks: ['style:chef_hat'] }),
  m('life_4', 'lifestyle', 4, 'Küchenchef', 'Erreiche Kochen Level 8 und koche 60 Mahlzeiten.', [{ metric: 'cookingLevel', value: 8 }, { metric: 'mealsCooked', value: 60 }], { coins: 200, xp: 400, unlocks: ['title:master_chef', 'style:chef_jacket'] }),
  m('life_5', 'lifestyle', 5, 'Fester Bestandteil', 'Spiele 30 Tage und hole 40 Quest-Belohnungen ab.', [{ metric: 'daysPlayed', value: 30 }, { metric: 'questsClaimed', value: 40 }], { coins: 300, xp: 700, unlocks: ['emote:laugh'] }),
  m('life_6', 'lifestyle', 6, 'Lebenskünstler', 'Kochen Level 15, 100 Spieltage, 200 km zu Fuss.', [{ metric: 'cookingLevel', value: 15 }, { metric: 'daysPlayed', value: 100 }, { metric: 'walkedKm', value: 200 }], { coins: 600, xp: 1500, unlocks: ['title:lifestyle_guru'] }),
  // ── Entrepreneur ──
  m('ent_1', 'entrepreneur', 1, 'Erster Lohn', 'Arbeite eine Schicht im Supermarkt.', [{ metric: 'shifts', value: 1 }], { coins: 40, xp: 60 }),
  m('ent_2', 'entrepreneur', 2, 'Fleissige Hände', 'Arbeite 10 Schichten, davon eine perfekt.', [{ metric: 'shifts', value: 10 }, { metric: 'perfectShifts', value: 1 }], { coins: 80, xp: 120, unlocks: ['title:shelf_hero'] }),
  m('ent_3', 'entrepreneur', 3, 'Sparfuchs', 'Besitze 1500 Coins gleichzeitig.', [{ metric: 'coinsHeld', value: 1500 }], { coins: 120, xp: 250 }),
  m('ent_4', 'entrepreneur', 4, 'Geschäftssinn', 'Verdiene insgesamt 5000 Coins.', [{ metric: 'coinsEarned', value: 5000 }], { coins: 200, xp: 400, unlocks: ['style:medal'] }),
  m('ent_5', 'entrepreneur', 5, 'Stammkunde', 'Kaufe 300 Artikel und arbeite 50 Schichten.', [{ metric: 'itemsBought', value: 300 }, { metric: 'shifts', value: 50 }], { coins: 300, xp: 700, unlocks: ['title:entrepreneur'] }),
  m('ent_6', 'entrepreneur', 6, 'Investor', 'Verdiene 25 000 Coins – bereit für das eigene Studio (bald).', [{ metric: 'coinsEarned', value: 25000 }], { coins: 600, xp: 1500, unlocks: ['title:gym_tycoon'] }),
];

export const MILESTONE_MAP: Record<string, Milestone> = Object.fromEntries(MILESTONES.map((x) => [x.id, x]));

/** Prestige: ab Level 100 + Tier Legend, rein kosmetisch. */
export const PRESTIGE_CONFIG = {
  minLevel: 100,
  maxPrestige: 10,
  /** Für jede weitere Prestige-Stufe: zusätzliche Level seit der letzten Stufe. */
  levelsPerPrestige: 10,
  rewards: [
    { prestige: 1, unlocks: ['title:prestige_1', 'frame:prestige'] },
    { prestige: 3, unlocks: ['title:prestige_3', 'emote:high_five'] },
    { prestige: 5, unlocks: ['title:prestige_5', 'trophy:prestige'] },
    { prestige: 10, unlocks: ['title:prestige_10'] },
  ],
} as const;
