/**
 * Zentrale Balancing-Werte. Alle Zahlen sind hier gebündelt, damit sie ohne Codeänderung angepasst werden können.
 * Siehe docs/BALANCING.md für Begründungen.
 */
import type { Needs, NeedsDelta } from '../types/game';

export const TIME_CONFIG = {
  /** Spielminute, mit der ein neuer Tag beginnt (07:00). */
  dayStartMinute: 7 * 60,
  /** Echtsekunden pro Spielstunde bei Geschwindigkeit 1×. */
  realSecondsPerGameHour: 60,
  /** Ab dieser Spielminute erinnert das Spiel ans Schlafen (23:00). */
  bedtimeReminderMinute: 23 * 60,
  /** Ab dieser Minute schläft der Charakter vor Erschöpfung ein (02:00 Folgetag). */
  collapseMinute: 26 * 60,
  /** Aufwachen am Folgetag in Minuten relativ zum alten Tag (07:00 + 24h). */
  wakeMinuteNextDay: 31 * 60,
} as const;

export const NEEDS_CONFIG = {
  start: { energy: 85, satiety: 60, regeneration: 90, wellbeing: 70 } satisfies Needs,
  /** Veränderung pro Spielstunde im Wachzustand. */
  perHourAwake: { energy: -4, satiety: -5, regeneration: 3, wellbeing: 0 } satisfies Needs,
  /** Veränderung pro geschlafener Stunde. */
  perHourSleep: { energy: 12.5, satiety: -1.5, regeneration: 11, wellbeing: 1 } satisfies Needs,
  /** Wohlbefinden-Drift pro Stunde, abhängig von anderen Werten. */
  wellbeingDrift: {
    lowThreshold: 20,
    lowPenaltyPerHour: -3,
    balancedThreshold: 50,
    balancedBonusPerHour: 1,
  },
  /** Zusätzliches Wohlbefinden pro Stunde im Park. */
  parkWellbeingPerHour: 4,
  /** Unter diesem Energiewert ist Training gesperrt. */
  minEnergyForTraining: 15,
  /** Unter diesem Energiewert läuft der Charakter langsamer. */
  tiredEnergyThreshold: 15,
  tiredSpeedMultiplier: 0.8,
  /** Unter dieser Sättigung gibt es weniger Trainings-XP. */
  hungryThreshold: 15,
  hungryXpMultiplier: 0.75,
  /** Wohlbefinden beeinflusst XP. */
  happyThreshold: 70,
  happyXpMultiplier: 1.1,
  sadThreshold: 30,
  sadXpMultiplier: 0.9,
  /** Mindestschlaf für den Ausgeschlafen-Bonus. */
  wellRestedHours: 7,
  wellRestedWellbeing: 8,
  /** Einschlafen vor Erschöpfung (02:00). */
  collapseEnergyCap: 60,
  collapseWellbeingPenalty: -10,
} as const;

export const ACTIVITY_CONFIG = {
  nap: { minutes: 120, effects: { energy: 22, regeneration: 14, satiety: -3 } satisfies NeedsDelta },
  benchRest: { minutes: 30, effects: { energy: 5, regeneration: 10, wellbeing: 8 } satisfies NeedsDelta, maxPerDay: 6 },
  stretch: { minutes: 20, effects: { regeneration: 6, wellbeing: 5, energy: -2 } satisfies NeedsDelta, mobilityXp: 18, xp: 8, maxRewardedPerDay: 4 },
  water: { minutes: 5, effects: { energy: 3, wellbeing: 2 } satisfies NeedsDelta, maxPerDay: 5 },
  tv: { minutes: 60, effects: { wellbeing: 10, energy: 2, satiety: -2 } satisfies NeedsDelta },
  freeMeal: { itemId: 'porridge', perDay: 2 },
  sessionWellbeingBonus: 3,
} as const;

export const TRAINING_CONFIG = {
  /** Anteil erfolgreicher Wiederholungen, ab dem ein Satz als erfolgreich gilt. */
  successfulSetRatio: 0.6,
  perfectBonus: 0.5,
  /** XP-Zuschlag pro Laststufe (Index). */
  loadXpBonusPerStep: 0.15,
  /** Abnehmende XP bei vielen Sätzen derselben Übung pro Tag. */
  diminishing: [
    { fromSet: 1, multiplier: 1 },
    { fromSet: 5, multiplier: 0.5 },
    { fromSet: 9, multiplier: 0.1 },
  ],
} as const;

export const JOG_CONFIG = {
  speedMultiplier: 1.7,
  checkpoints: 4,
  /** Pro Runde. */
  lapEffects: { energy: -4, satiety: -2, wellbeing: 2, regeneration: -1 } satisfies NeedsDelta,
  lapMinutes: 6,
  lapXp: 14,
  lapEnduranceXp: 16,
  lapMobilityXp: 5,
  lapLegsXp: 10,
  lapCoreXp: 4,
  lapDistanceMeters: 400,
  /** Volle XP nur für die ersten N Runden pro Tag. */
  fullXpLapsPerDay: 8,
  reducedMultiplier: 0.25,
  minEnergy: 10,
} as const;

export const ECONOMY_CONFIG = {
  startCoins: 250,
  inventorySlots: 30,
  maxStack: 99,
  levelUpCoinsPerLevel: 25,
} as const;

export const JOB_CONFIG = {
  shelfShift: {
    name: 'Regale einräumen',
    basePay: 30,
    payPerCorrect: 2,
    perfectBonus: 10,
    items: 20,
    minutes: 120,
    effects: { energy: -10, satiety: -6, wellbeing: 1 } satisfies NeedsDelta,
    xp: 30,
    maxPerDay: 2,
    openFrom: 8 * 60,
    openUntil: 20 * 60,
    minEnergy: 15,
  },
} as const;

export const PROGRESSION_CONFIG = {
  /** 2.0: Road to Legend reicht bis Level 100 (+ Prestige), Kappung bei 150. */
  maxLevel: 150,
  /** xpToNext(level) = round(base + factor * (level-1)^exponent) – sanfter Anstieg für 100 Level. */
  levelCurve: { base: 100, factor: 40, exponent: 1.2 },
  maxSkillLevel: 20,
  skillCurve: { base: 60, exponent: 1.35 },
  maxMuscleLevel: 20,
  muscleCurve: { base: 40, exponent: 1.3 },
  /** Kochlevel verstärkt Mahlzeiten um x pro Level über 1. */
  cookingEffectPerLevel: 0.05,
  cookingEffectMax: 1.5,
} as const;

export const SAVE_CONFIG = {
  autosaveIntervalMs: 60_000,
  storagePrefix: 'fittown',
} as const;
