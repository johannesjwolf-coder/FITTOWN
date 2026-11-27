/**
 * Quests und tägliche Aufgaben. Fortschritt entsteht über Spielereignisse (GameEvent).
 */
import type { DailyQuestTemplate, QuestDef } from '../types/game';

export const QUESTS: QuestDef[] = [
  {
    id: 'q_first_workout',
    title: 'Erstes Training',
    description: 'Coach Mara wartet im Fitnessstudio. Schliesse dein erstes Training an einem Gerät ab.',
    objectives: [{ kind: 'event', event: 'training_session_completed', count: 1, label: 'Training abschliessen' }],
    reward: { coins: 40, xp: 40 },
  },
  {
    id: 'q_shopping',
    title: 'Wocheneinkauf',
    description: 'Dein Kühlschrank ist ziemlich leer. Kaufe im Supermarkt drei Lebensmittel.',
    objectives: [{ kind: 'event', event: 'item_bought', count: 3, label: 'Lebensmittel kaufen' }],
    reward: { coins: 30, xp: 25, items: [{ itemId: 'vegetables', qty: 2 }] },
  },
  {
    id: 'q_first_meal',
    title: 'Hobbykoch',
    description: 'Bereite in deiner Küche deine erste eigene Mahlzeit zu.',
    objectives: [{ kind: 'event', event: 'meal_cooked', count: 1, label: 'Mahlzeit kochen' }],
    reward: { coins: 35, xp: 30, items: [{ itemId: 'eggs', qty: 2 }] },
  },
  {
    id: 'q_park_jog',
    title: 'Frische Luft',
    description: 'Lina dreht jeden Tag ihre Runden im Park. Lauf auch eine Runde auf der Laufbahn.',
    objectives: [{ kind: 'event', event: 'jog_lap_completed', count: 1, label: 'Runde joggen' }],
    reward: { coins: 30, xp: 30, items: [{ itemId: 'cloth_runners', qty: 1 }] },
  },
  {
    id: 'q_meet_people',
    title: 'Neue Gesichter',
    description: 'Stell dich deinen Nachbarn vor. Sprich mit drei verschiedenen Bewohnern von FitTown.',
    objectives: [{ kind: 'uniqueNpcs', count: 3, label: 'Bewohner kennenlernen' }],
    reward: { coins: 25, xp: 25 },
  },
  {
    id: 'q_first_shift',
    title: 'Ehrliche Arbeit',
    description: 'Theo sucht Hilfe im Supermarkt. Übernimm eine Schicht beim Regale einräumen.',
    objectives: [{ kind: 'event', event: 'shift_completed', count: 1, label: 'Schicht abschliessen' }],
    reward: { xp: 30, items: [{ itemId: 'fitness_tracker', qty: 1 }] },
  },
  {
    id: 'q_personal_record',
    title: 'Über dich hinaus',
    description: 'Verbessere einen persönlichen Rekord – mehr Gewicht, mehr Wiederholungen oder mehr Distanz.',
    objectives: [{ kind: 'event', event: 'record_improved', count: 1, label: 'Rekord verbessern' }],
    reward: { coins: 60, xp: 50, items: [{ itemId: 'gym_gloves', qty: 1 }] },
    requires: ['q_first_workout'],
  },
  {
    id: 'q_level5',
    title: 'Auf dem Weg',
    description: 'Sammle Erfahrung bei allen Aktivitäten und erreiche Level 5.',
    objectives: [{ kind: 'level', level: 5, label: 'Level 5 erreichen' }],
    reward: { coins: 150, items: [{ itemId: 'cloth_hoodie', qty: 1 }, { itemId: 'cloth_wristband', qty: 1 }] },
  },
];

export const QUEST_MAP: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

export const DAILY_QUEST_TEMPLATES: DailyQuestTemplate[] = [
  {
    id: 'd_sets',
    title: 'Fleissig an den Geräten',
    objective: { kind: 'event', event: 'training_set_completed', count: 4, label: 'Erfolgreiche Trainingssätze', filter: { successful: true } },
    reward: { coins: 30, xp: 25 },
  },
  {
    id: 'd_meals',
    title: 'Gut versorgt',
    objective: { kind: 'event', event: 'meal_eaten', count: 2, label: 'Mahlzeiten essen' },
    reward: { coins: 20, xp: 20 },
  },
  {
    id: 'd_laps',
    title: 'Rundendreher',
    objective: { kind: 'event', event: 'jog_lap_completed', count: 3, label: 'Runden im Park' },
    reward: { coins: 25, xp: 25 },
  },
  {
    id: 'd_cook',
    title: 'Küchenzauber',
    objective: { kind: 'event', event: 'meal_cooked', count: 1, label: 'Gericht kochen' },
    reward: { coins: 20, xp: 15 },
  },
  {
    id: 'd_earn',
    title: 'Fleissige Hände',
    objective: { kind: 'event', event: 'coins_earned', count: 50, label: 'Coins verdienen' },
    reward: { xp: 35 },
  },
  {
    id: 'd_stretch',
    title: 'Locker bleiben',
    objective: { kind: 'event', event: 'stretched', count: 2, label: 'Dehnen' },
    reward: { coins: 15, xp: 20 },
  },
  {
    id: 'd_talk',
    title: 'Plauderstunde',
    objective: { kind: 'event', event: 'npc_talked', count: 2, label: 'Mit Bewohnern sprechen' },
    reward: { coins: 15, xp: 15 },
  },
];

export const DAILY_QUEST_MAP: Record<string, DailyQuestTemplate> = Object.fromEntries(DAILY_QUEST_TEMPLATES.map((q) => [q.id, q]));

export const DAILY_QUESTS_PER_DAY = 2;
