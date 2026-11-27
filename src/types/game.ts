/**
 * Zentrale Typdefinitionen für FitTown.
 * Diese Datei ist der Vertrag zwischen Daten, Systemen, Stores, Phaser und React.
 */

// ───────────────────────────── Grundtypen ─────────────────────────────

export type NeedId = 'energy' | 'satiety' | 'regeneration' | 'wellbeing';
export type Needs = Record<NeedId, number>;
export type NeedsDelta = Partial<Record<NeedId, number>>;

export type SkillId = 'strength' | 'endurance' | 'mobility' | 'cooking';
export type MuscleId = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'core';

/** Fortschritt innerhalb eines Levels. `xp` zählt nur innerhalb des aktuellen Levels. */
export interface Progress {
  level: number;
  xp: number;
}

export type MapId = 'town' | 'home' | 'gym' | 'market' | 'park';
export type Facing = 'down' | 'up' | 'left' | 'right';

// ───────────────────────────── Aussehen ─────────────────────────────

export type BodyTypeId = 'slim' | 'regular' | 'strong';
export type ClothingSlot = 'top' | 'bottom' | 'shoes' | 'accessory';

export interface Appearance {
  bodyType: BodyTypeId;
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  top: string;
  topColor: string;
  bottom: string;
  bottomColor: string;
  shoes: string;
  shoesColor: string;
  accessory: string;
  accessoryColor: string;
}

// ───────────────────────────── Items ─────────────────────────────

export type ItemCategory = 'food' | 'meal' | 'clothing' | 'equipment' | 'consumable' | 'furniture';
export type ShopCategory = 'dry' | 'cool' | 'produce' | 'snacks' | 'icecream';
export type EquipSlot = 'hands' | 'wrist' | 'feet';

export interface FoodProps {
  satiety: number;
  energy?: number;
  regeneration?: number;
  wellbeing?: number;
  /** Kann direkt gegessen werden (sonst nur als Kochzutat). */
  edible: boolean;
  /** Spielminuten, die das Essen dauert. */
  eatMinutes: number;
}

export interface EquipmentBonus {
  /** Multiplikator-Zuschlag auf Skill-XP, z. B. { strength: 0.05 } = +5 %. */
  skillXp?: Partial<Record<SkillId, number>>;
  /** Zuschlag auf Jogging-Tempo (0.1 = +10 %). */
  jogSpeed?: number;
  /** Reduktion der Energie-Kosten beim Training (0.1 = −10 %). */
  energyCost?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  /** Icon-ID für den Pixel-Art-Generator (src/game/art/icons.ts). */
  icon: string;
  /** Kaufpreis in Coins. 0 = nicht käuflich. */
  price: number;
  stackSize: number;
  shopCategory?: ShopCategory;
  food?: FoodProps;
  clothing?: { slot: ClothingSlot; style: string };
  equipment?: { slot: EquipSlot; bonus: EquipmentBonus };
  consumable?: { effects: NeedsDelta; minutes: number };
}

export interface InventorySlot {
  itemId: string;
  qty: number;
}

export interface Inventory {
  slots: (InventorySlot | null)[];
}

// ───────────────────────────── Rezepte ─────────────────────────────

export interface RecipeIngredient {
  /** Eine der Alternativen wird verbraucht (z. B. Poulet ODER Tofu). */
  oneOf: string[];
  qty: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  description: string;
  ingredients: RecipeIngredient[];
  /** Ergebnis-Item (Kategorie meal). */
  resultItemId: string;
  minutes: number;
  cookingXp: number;
  xp: number;
  requiredCookingLevel: number;
}

// ───────────────────────────── Training ─────────────────────────────

export type MinigameType = 'timing' | 'rhythm' | 'endurance' | 'sorting';

export interface ExerciseLoad {
  value: number;
  /** Notwendiges Skill-Level, um diese Last zu wählen. */
  requiredLevel: number;
}

export interface ExerciseDef {
  id: string;
  name: string;
  description: string;
  skill: SkillId;
  /** Anteilige Verteilung der Muskel-XP (Summe ≈ 1). */
  muscles: Partial<Record<MuscleId, number>>;
  difficulty: 1 | 2 | 3 | 4 | 5;
  energyCostPerSet: number;
  regenerationCostPerSet: number;
  satietyCostPerSet: number;
  /** Charakter-XP pro erfolgreicher Wiederholung (bei Ausdauer: pro Segment). */
  xpPerRep: number;
  skillXpPerRep: number;
  muscleXpPerRep: number;
  unit: 'kg' | 'km/h';
  loads: ExerciseLoad[];
  repsPerSet: number;
  minutesPerSet: number;
  minigame: MinigameType;
  /** Objekt-Pose während des Trainings. */
  pose: 'bench' | 'curl' | 'run' | 'pull';
}

/** Ergebnis eines gespielten Satzes, geliefert vom Minigame. */
export interface SetResult {
  exerciseId: string;
  loadIndex: number;
  reps: number;
  perfect: number;
  misses: number;
  /** Für Ausdauer: zurückgelegte Meter. */
  distance?: number;
  /** Anteil der Zeit im Zielbereich (0–1), nur Ausdauer. */
  zoneRatio?: number;
  aborted?: boolean;
}

export interface SetOutcome {
  result: SetResult;
  xp: number;
  skillXp: number;
  successful: boolean;
  newRecords: RecordEntry[];
  /** Multiplikatoren, die angewendet wurden (für Feedback). */
  notes: string[];
}

export interface ExerciseStats {
  bestLoad: number;
  bestRepsAtBestLoad: number;
  bestDistance: number;
  totalReps: number;
  totalSets: number;
  sessions: number;
  xpEarned: number;
}

export interface RecordEntry {
  exerciseId: string;
  kind: 'load' | 'reps' | 'distance' | 'lap' | 'laps';
  value: number;
  day: number;
}

export interface JoggingStats {
  laps: number;
  runs: number;
  bestLapSeconds: number;
  mostLapsInRun: number;
  distance: number;
}

export interface TrainingStats {
  byExercise: Record<string, ExerciseStats>;
  totalSessions: number;
  totalSets: number;
  totalReps: number;
  totalXp: number;
  records: RecordEntry[];
  jogging: JoggingStats;
}

export interface ActiveTraining {
  exerciseId: string;
  loadIndex: number;
  setsDone: number;
  successfulSets: number;
  xpEarned: number;
  lastOutcome: SetOutcome | null;
}

// ───────────────────────────── Quests ─────────────────────────────

export type GameEvent =
  | { type: 'training_set_completed'; exerciseId: string; reps: number; successful: boolean; perfect?: number }
  | { type: 'training_session_completed'; exerciseId: string; sets: number }
  | { type: 'meal_cooked'; recipeId: string }
  | { type: 'meal_eaten'; itemId: string }
  | { type: 'item_bought'; itemId: string; qty: number }
  | { type: 'jog_lap_completed'; seconds: number }
  | { type: 'npc_talked'; npcId: string; firstTime: boolean }
  | { type: 'shift_completed'; pay: number; perfect?: boolean }
  | { type: 'record_improved'; exerciseId: string }
  | { type: 'coins_earned'; amount: number }
  | { type: 'stretched' }
  | { type: 'slept' }
  | { type: 'bench_rested' }
  | { type: 'napped' }
  | { type: 'quest_claimed'; questId: string; daily: boolean }
  | { type: 'milestone_claimed'; milestoneId: string }
  | { type: 'achievement_unlocked'; achievementId: string };

export type QuestObjective =
  | { kind: 'event'; event: GameEvent['type']; count: number; label: string; filter?: Record<string, string | boolean> }
  | { kind: 'level'; level: number; label: string }
  | { kind: 'uniqueNpcs'; count: number; label: string };

export interface QuestReward {
  coins?: number;
  xp?: number;
  items?: { itemId: string; qty: number }[];
  unlocks?: string[];
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  objectives: QuestObjective[];
  reward: QuestReward;
  /** Quest wird aktiv, sobald diese Quests abgeschlossen sind. */
  requires?: string[];
}

export type QuestStatus = 'locked' | 'active' | 'completed' | 'claimed';

export interface QuestState {
  status: QuestStatus;
  progress: number[];
}

export interface DailyQuestTemplate {
  id: string;
  title: string;
  objective: QuestObjective & { kind: 'event' };
  reward: QuestReward;
}

export interface DailyQuestState {
  templateId: string;
  status: QuestStatus;
  progress: number;
}

// ───────────────────────────── NPCs ─────────────────────────────

export type NpcService = 'shop' | 'job' | 'trainingTips';

export interface NpcDialogueLine {
  text: string;
  /** Optional nur zu bestimmten Tageszeiten (Spielstunden, inkl.). */
  hours?: [number, number];
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  personality: string;
  mapId: MapId;
  /** Kachelposition. */
  x: number;
  y: number;
  facing: Facing;
  appearance: Appearance;
  greeting: string;
  lines: NpcDialogueLine[];
  services?: NpcService[];
  /** Bewegungsverhalten in der Welt. */
  behavior: { kind: 'idle' } | { kind: 'wander'; radius: number } | { kind: 'patrol'; path: [number, number][]; speed: number };
}

export interface NpcState {
  met: boolean;
  talks: number;
  friendship: number;
  lastTalkDay: number;
}

// ───────────────────────────── Interaktionen & Karten ─────────────────────────────

export type InteractionDef =
  | { kind: 'bed' }
  | { kind: 'wardrobe' }
  | { kind: 'fridge' }
  | { kind: 'stove' }
  | { kind: 'pantry' }
  | { kind: 'table' }
  | { kind: 'tv' }
  | { kind: 'exercise'; exerciseId: string }
  | { kind: 'shop'; category?: ShopCategory }
  | { kind: 'job' }
  | { kind: 'bench' }
  | { kind: 'stretch' }
  | { kind: 'water' }
  | { kind: 'statsBoard' }
  | { kind: 'jogStart' }
  | { kind: 'mirror' }
  | { kind: 'sign'; title: string; text: string }
  | { kind: 'npc'; npcId: string }
  | { kind: 'locked'; text: string }
  | { kind: 'pet'; animalId: string };

export interface InteractionTarget {
  def: InteractionDef;
  label: string;
}

// ───────────────────────────── Zeit, Tageszähler, Einstellungen ─────────────────────────────

export interface GameTime {
  day: number;
  /** Minuten seit 00:00 des aktuellen Spieltags. Kann über 1440 steigen, bis geschlafen wird. */
  minutes: number;
}

export interface DailyCounters {
  day: number;
  setsByExercise: Record<string, number>;
  freeMealsTaken: number;
  shiftsDone: number;
  stretches: number;
  benchRests: number;
  waterDrinks: number;
  laps: number;
  mealsEaten: number;
  tvWatched: number;
}

export interface WorldPosition {
  mapId: MapId;
  x: number;
  y: number;
  facing: Facing;
}

export type TimeSpeed = 0.5 | 1 | 2;

export interface Settings {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  timeSpeed: TimeSpeed;
  touchControls: 'auto' | 'on' | 'off';
  reduceMotion: boolean;
}

// ───────────────────────────── Spielzustand ─────────────────────────────

export interface PlayerState {
  name: string;
  appearance: Appearance;
  level: number;
  xp: number;
  coins: number;
}

// ───────────────────────────── 2.0: Langzeitfortschritt & Navigation ─────────────────────────────

/** Lebenslange Zähler (nie zurückgesetzt) – Grundlage für Karriere, Achievements und Statistiken. */
export interface LifetimeStats {
  mealsCooked: number;
  recipesCooked: string[];
  mealsEaten: number;
  shifts: number;
  perfectShifts: number;
  coinsEarned: number;
  coinsSpent: number;
  itemsBought: number;
  stretches: number;
  benchRests: number;
  questsClaimed: number;
  dailyQuestsClaimed: number;
  npcsTalked: number;
  daysPlayed: number;
  /** Zurückgelegte Strecke zu Fuss in Metern (1 Kachel = 1 m). */
  walkedMeters: number;
  naps: number;
  sleeps: number;
  perfectReps: number;
  emotesUsed: number;
  animalsPetted: number;
}

export interface CareerState {
  /** Abgeschlossene (abgeholte) Karriere-Meilensteine. */
  claimedMilestones: string[];
  /** Freiwillige Prestige-Stufe (ab Level 100). */
  prestige: number;
}

export interface Waypoint {
  id: string;
  mapId: MapId;
  /** Kachelkoordinaten */
  x: number;
  y: number;
  label: string;
}

export interface NavTarget {
  mapId: MapId;
  x: number;
  y: number;
  label: string;
  kind: 'waypoint' | 'place' | 'quest' | 'event' | 'friend';
}

export interface GameState {
  version: number;
  createdAt: string;
  player: PlayerState;
  time: GameTime;
  world: WorldPosition;
  needs: Needs;
  skills: Record<SkillId, Progress>;
  muscles: Record<MuscleId, Progress>;
  inventory: Inventory;
  equipment: Partial<Record<EquipSlot, string>>;
  stats: TrainingStats;
  quests: Record<string, QuestState>;
  dailyQuests: { day: number; quests: DailyQuestState[] };
  daily: DailyCounters;
  npcs: Record<string, NpcState>;
  unlocks: string[];
  flags: Record<string, boolean>;
  // ── seit Version 2 ──
  lifetime: LifetimeStats;
  career: CareerState;
  /** Freigeschaltete Achievements: id → Spieltag der Freischaltung. */
  achievements: Record<string, number>;
  /** Ausgewählter Titel (Unlock-Key `title:<id>` muss vorhanden sein). */
  selectedTitle: string | null;
  /** Entdeckte Orte (IDs aus src/data/places.ts). */
  visitedPlaces: string[];
  waypoints: Waypoint[];
  navTarget: NavTarget | null;
}

/** Ergebnis einer Systemoperation. */
export type Result<T = GameState> = { ok: true; state: T; events: GameEvent[]; message?: string } | { ok: false; error: string };
