/**
 * Achievements, Titel und Emotes. Alle Belohnungen sind kosmetisch oder kleine Coin-/XP-Boni – keine Lootboxen.
 * Online-Achievements werden über Online-Zähler (Freunde, Clubs, Saisons) geprüft und sind Bonus, nicht Pflicht.
 */
import type { Requirement } from './career';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export const RARITY_INFO: Record<Rarity, { name: string; color: string; icon: string }> = {
  common: { name: 'Gewöhnlich', color: '#9aa3ad', icon: 'rarity_common' },
  uncommon: { name: 'Ungewöhnlich', color: '#6fbf73', icon: 'rarity_uncommon' },
  rare: { name: 'Selten', color: '#5c9bd6', icon: 'rarity_rare' },
  epic: { name: 'Episch', color: '#9b7fc9', icon: 'rarity_epic' },
  legendary: { name: 'Legendär', color: '#f2a03c', icon: 'rarity_legendary' },
};

/** Online-Kennzahlen (vom Server geliefert), für Online-Achievements. */
export type OnlineMetric = 'friends' | 'sharedActivities' | 'clubFounded' | 'clubMember' | 'bestLeague' | 'eventsJoined' | 'eventPodiums' | 'challengesWon' | 'onlineChallenges';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  category: 'training' | 'endurance' | 'lifestyle' | 'economy' | 'explore' | 'social' | 'career' | 'secret';
  /** Lokale Bedingungen (alle müssen erfüllt sein). */
  requirements?: Requirement[];
  /** Online-Bedingung (nur mit Account). */
  online?: { metric: OnlineMetric; value: number };
  /** Versteckt, bis freigeschaltet. */
  hidden?: boolean;
  reward: { coins?: number; unlocks?: string[] };
  icon: string;
}

const a = (def: AchievementDef) => def;

export const ACHIEVEMENTS: AchievementDef[] = [
  // Training
  a({ id: 'first_steps', name: 'First Steps', description: 'Schliesse deinen ersten Trainingssatz ab.', rarity: 'common', category: 'training', requirements: [{ metric: 'totalSets', value: 1 }], reward: { coins: 10 }, icon: 'dumbbell' }),
  a({ id: 'gym_beginner', name: 'Gym Beginner', description: 'Absolviere 5 Trainingseinheiten.', rarity: 'common', category: 'training', requirements: [{ metric: 'sessions', value: 5 }], reward: { coins: 25, unlocks: ['title:gym_beginner'] }, icon: 'dumbbell' }),
  a({ id: 'perfectionist', name: 'Perfektionist', description: 'Schaffe 100 perfekte Wiederholungen.', rarity: 'uncommon', category: 'training', requirements: [{ metric: 'perfectReps', value: 100 }], reward: { coins: 40 }, icon: 'star' }),
  a({ id: 'iron_warrior', name: 'Iron Warrior', description: 'Absolviere 300 Trainingssätze.', rarity: 'rare', category: 'training', requirements: [{ metric: 'totalSets', value: 300 }], reward: { coins: 100, unlocks: ['title:iron_warrior'] }, icon: 'strength' }),
  a({ id: 'heavy_lifter', name: 'Heavy Lifter', description: 'Drücke 80 kg beim Bankdrücken.', rarity: 'epic', category: 'training', requirements: [{ metric: 'bestBench', value: 80 }], reward: { coins: 150, unlocks: ['trophy:bench'] }, icon: 'trophy' }),
  a({ id: 'centurion', name: 'Centurion', description: 'Drücke 100 kg beim Bankdrücken.', rarity: 'legendary', category: 'training', requirements: [{ metric: 'bestBench', value: 100 }], reward: { coins: 300, unlocks: ['title:centurion'] }, icon: 'trophy' }),
  a({ id: 'curl_king', name: 'Curl King', description: 'Schaffe Bizepscurls mit 16 kg.', rarity: 'rare', category: 'training', requirements: [{ metric: 'bestCurl', value: 16 }], reward: { coins: 80 }, icon: 'dumbbell' }),
  a({ id: 'rep_machine', name: 'Wiederholungsmaschine', description: 'Sammle 5000 Wiederholungen.', rarity: 'epic', category: 'training', requirements: [{ metric: 'totalReps', value: 5000 }], reward: { coins: 150 }, icon: 'stats' }),
  // Ausdauer
  a({ id: 'first_lap', name: 'Erste Runde', description: 'Laufe eine Runde im Park.', rarity: 'common', category: 'endurance', requirements: [{ metric: 'laps', value: 1 }], reward: { coins: 10 }, icon: 'shoe' }),
  a({ id: 'ten_k', name: '10K', description: 'Laufe insgesamt 10 Kilometer.', rarity: 'uncommon', category: 'endurance', requirements: [{ metric: 'jogDistance', value: 10000 }], reward: { coins: 40 }, icon: 'shoe' }),
  a({ id: 'marathon_master', name: 'Marathon Master', description: 'Laufe insgesamt 42,2 Kilometer.', rarity: 'rare', category: 'endurance', requirements: [{ metric: 'jogDistance', value: 42195 }], reward: { coins: 120, unlocks: ['title:marathon_master'] }, icon: 'trophy' }),
  a({ id: 'speedster', name: 'Speedster', description: 'Laufe eine Runde unter 18 Sekunden.', rarity: 'epic', category: 'endurance', requirements: [{ metric: 'bestLapSeconds', op: '<=', value: 18 }], reward: { coins: 150, unlocks: ['title:speedster'] }, icon: 'energy' }),
  a({ id: 'treadmill_pro', name: 'Laufband-Profi', description: 'Schaffe 2 km in einem Laufband-Satz.', rarity: 'uncommon', category: 'endurance', requirements: [{ metric: 'treadmillDistance', value: 2000 }], reward: { coins: 40 }, icon: 'endurance' }),
  a({ id: 'ultra', name: 'Ultraläufer', description: 'Laufe 15 Runden in einem einzigen Lauf.', rarity: 'legendary', category: 'endurance', requirements: [{ metric: 'mostLapsInRun', value: 15 }], reward: { coins: 300 }, icon: 'shoe' }),
  // Lifestyle
  a({ id: 'first_meal', name: 'Guten Appetit', description: 'Koche deine erste Mahlzeit.', rarity: 'common', category: 'lifestyle', requirements: [{ metric: 'mealsCooked', value: 1 }], reward: { coins: 10 }, icon: 'pan' }),
  a({ id: 'master_chef', name: 'Master Chef', description: 'Erreiche Kochen Level 10.', rarity: 'rare', category: 'lifestyle', requirements: [{ metric: 'cookingLevel', value: 10 }], reward: { coins: 120, unlocks: ['title:master_chef'] }, icon: 'cooking' }),
  a({ id: 'all_recipes', name: 'Kochbuch komplett', description: 'Koche jedes Rezept mindestens einmal.', rarity: 'uncommon', category: 'lifestyle', requirements: [{ metric: 'distinctRecipes', value: 5 }], reward: { coins: 50 }, icon: 'pan' }),
  a({ id: 'well_rested', name: 'Ausgeschlafen', description: 'Spiele 7 Tage.', rarity: 'common', category: 'lifestyle', requirements: [{ metric: 'daysPlayed', value: 7 }], reward: { coins: 30 }, icon: 'moon' }),
  a({ id: 'flexible', name: 'Gummimensch', description: 'Erreiche Beweglichkeit Level 8.', rarity: 'rare', category: 'lifestyle', requirements: [{ metric: 'mobilityLevel', value: 8 }], reward: { coins: 100 }, icon: 'mobility' }),
  a({ id: 'quest_hunter', name: 'Questjäger', description: 'Hole 25 Quest-Belohnungen ab.', rarity: 'uncommon', category: 'lifestyle', requirements: [{ metric: 'questsClaimed', value: 25 }], reward: { coins: 50 }, icon: 'quest' }),
  // Wirtschaft
  a({ id: 'first_coins', name: 'Erster Lohn', description: 'Verdiene deine ersten Coins mit Arbeit.', rarity: 'common', category: 'economy', requirements: [{ metric: 'shifts', value: 1 }], reward: { coins: 10 }, icon: 'coin' }),
  a({ id: 'perfect_shift', name: 'Ordnungsliebe', description: 'Sortiere eine ganze Schicht fehlerfrei ein.', rarity: 'uncommon', category: 'economy', requirements: [{ metric: 'perfectShifts', value: 1 }], reward: { coins: 40 }, icon: 'check' }),
  a({ id: 'rich', name: 'Gut betucht', description: 'Besitze 3000 Coins.', rarity: 'rare', category: 'economy', requirements: [{ metric: 'coinsHeld', value: 3000 }], reward: { unlocks: ['title:big_spender'] }, icon: 'coin' }),
  // Entdecken
  a({ id: 'city_explorer', name: 'City Explorer', description: 'Entdecke alle Orte in FitTown.', rarity: 'rare', category: 'explore', requirements: [{ metric: 'placesVisited', value: 15 }], reward: { coins: 100, unlocks: ['title:city_explorer'] }, icon: 'map' }),
  a({ id: 'wanderer', name: 'Spaziergänger', description: 'Gehe insgesamt 10 km zu Fuss.', rarity: 'common', category: 'explore', requirements: [{ metric: 'walkedKm', value: 10 }], reward: { coins: 20 }, icon: 'shoe' }),
  a({ id: 'globetrotter', name: 'Globetrotter', description: 'Gehe insgesamt 100 km zu Fuss.', rarity: 'epic', category: 'explore', requirements: [{ metric: 'walkedKm', value: 100 }], reward: { coins: 150 }, icon: 'compass' }),
  a({ id: 'neighbourly', name: 'Gute Nachbarschaft', description: 'Unterhalte dich 30-mal mit Bewohnern.', rarity: 'uncommon', category: 'explore', requirements: [{ metric: 'npcsTalked', value: 30 }], reward: { coins: 40 }, icon: 'heart' }),
  // Karriere
  a({ id: 'career_bronze', name: 'Bronze erreicht', description: 'Erreiche die Karrierestufe Bronze.', rarity: 'uncommon', category: 'career', requirements: [{ metric: 'milestones', value: 2 }, { metric: 'level', value: 10 }], reward: { coins: 50 }, icon: 'badge_bronze' }),
  a({ id: 'career_gold', name: 'Gold erreicht', description: 'Erreiche die Karrierestufe Gold.', rarity: 'epic', category: 'career', requirements: [{ metric: 'milestones', value: 11 }, { metric: 'level', value: 35 }], reward: { coins: 200 }, icon: 'badge_gold' }),
  a({ id: 'fittown_legend', name: 'FitTown Legend', description: 'Erreiche die Karrierestufe Legend.', rarity: 'legendary', category: 'career', requirements: [{ metric: 'milestones', value: 28 }, { metric: 'level', value: 100 }], reward: { coins: 1000, unlocks: ['title:fittown_legend'] }, icon: 'badge_legend' }),
  a({ id: 'collector', name: 'Sammler', description: 'Schalte 20 Achievements frei.', rarity: 'epic', category: 'career', requirements: [{ metric: 'achievements', value: 20 }], reward: { coins: 200, unlocks: ['title:collector'] }, icon: 'medal' }),
  // Social (online)
  a({ id: 'social_butterfly', name: 'Social Butterfly', description: 'Habe 5 Freunde in FitTown.', rarity: 'uncommon', category: 'social', online: { metric: 'friends', value: 5 }, reward: { unlocks: ['emote:high_five', 'title:social_butterfly'] }, icon: 'friends' }),
  a({ id: 'team_player', name: 'Team Player', description: 'Schliesse 3 gemeinsame Aktivitäten ab.', rarity: 'rare', category: 'social', online: { metric: 'sharedActivities', value: 3 }, reward: { unlocks: ['title:team_player'] }, icon: 'friends' }),
  a({ id: 'club_founder', name: 'Club Founder', description: 'Gründe einen Fitness-Club.', rarity: 'rare', category: 'social', online: { metric: 'clubFounded', value: 1 }, reward: { unlocks: ['title:club_founder'] }, icon: 'club' }),
  a({ id: 'event_podium', name: 'Treppchen', description: 'Erreiche bei einem Event die Top 3.', rarity: 'epic', category: 'social', online: { metric: 'eventPodiums', value: 1 }, reward: { unlocks: ['trophy:event', 'title:champion'] }, icon: 'trophy' }),
  a({ id: 'season_champion', name: 'Season Champion', description: 'Erreiche in einer Saison die Liga Master oder höher.', rarity: 'legendary', category: 'social', online: { metric: 'bestLeague', value: 6 }, reward: { unlocks: ['title:season_champion', 'trophy:season'] }, icon: 'trophy' }),
  a({ id: 'challenger', name: 'Herausforderer', description: 'Gewinne 5 Freundschafts-Challenges.', rarity: 'rare', category: 'social', online: { metric: 'challengesWon', value: 5 }, reward: { unlocks: ['title:challenger'] }, icon: 'medal' }),
  // Geheim
  a({ id: 'duck_friend', name: 'Entenflüsterer', description: 'Streichle 10 Tiere in FitTown.', rarity: 'rare', category: 'secret', hidden: true, requirements: [{ metric: 'animalsPetted', value: 10 }], reward: { unlocks: ['title:animal_friend'] }, icon: 'heart' }),
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((x) => [x.id, x]));

export interface TitleDef {
  id: string;
  name: string;
  /** Farbe des Titels über dem Charakter. */
  color: string;
  source: string;
}

const t = (id: string, name: string, color: string, source: string): TitleDef => ({ id, name, color, source });

export const TITLES: TitleDef[] = [
  t('rookie', 'The Rookie', '#cfd6de', 'Start'),
  t('gym_beginner', 'Gym Beginner', '#9be6b4', 'Achievement „Gym Beginner“'),
  t('bronze_athlete', 'Bronze Athlete', '#e3a46e', 'Karrierestufe Bronze'),
  t('silver_athlete', 'Silver Athlete', '#dde3ea', 'Karrierestufe Silber'),
  t('gold_athlete', 'Gold Athlete', '#f2c94c', 'Karrierestufe Gold'),
  t('platinum_athlete', 'Platinum Athlete', '#8fd3d0', 'Karrierestufe Platin'),
  t('diamond_athlete', 'Diamond Athlete', '#a9cbf2', 'Karrierestufe Diamant'),
  t('fittown_legend', 'FitTown Legend', '#f0a5c4', 'Karrierestufe Legend'),
  t('iron_beast', 'Iron Beast', '#ec8a6c', 'Strength-Meilenstein'),
  t('gym_veteran', 'Gym Veteran', '#ec8a6c', 'Strength-Meilenstein'),
  t('iron_legend', 'Iron Legend', '#ff9a7a', 'Strength-Meilenstein'),
  t('iron_warrior', 'Iron Warrior', '#ec8a6c', 'Achievement „Iron Warrior“'),
  t('centurion', 'Centurion', '#ffb36b', 'Achievement „Centurion“'),
  t('morning_runner', 'Morning Runner', '#8fc7ef', 'Endurance-Meilenstein'),
  t('marathon_master', 'Marathon Master', '#8fc7ef', 'Endurance'),
  t('endless_runner', 'Endless Runner', '#a6d8ff', 'Endurance-Meilenstein'),
  t('speedster', 'Speedster', '#f7d774', 'Achievement „Speedster“'),
  t('allrounder', 'Allrounder', '#9be6b4', 'Allround-Meilenstein'),
  t('decathlete', 'Decathlete', '#9be6b4', 'Allround-Meilenstein'),
  t('city_explorer', 'City Explorer', '#f7d774', 'Entdecken'),
  t('master_chef', 'Master Chef', '#f7d774', 'Kochen'),
  t('lifestyle_guru', 'Lifestyle Guru', '#f2c94c', 'Lifestyle-Meilenstein'),
  t('shelf_hero', 'Regal-Held', '#c8b6f0', 'Entrepreneur-Meilenstein'),
  t('entrepreneur', 'Entrepreneur', '#c8b6f0', 'Entrepreneur-Meilenstein'),
  t('gym_tycoon', 'Gym Tycoon', '#d6c4ff', 'Entrepreneur-Meilenstein'),
  t('big_spender', 'Big Spender', '#f2c94c', 'Achievement „Gut betucht“'),
  t('collector', 'Collector', '#d6c4ff', 'Achievement „Sammler“'),
  t('social_butterfly', 'Social Butterfly', '#f2a7b8', 'Online: 5 Freunde'),
  t('team_player', 'Team Player', '#9be6b4', 'Online: gemeinsame Aktivitäten'),
  t('club_founder', 'Club Founder', '#a9cbf2', 'Online: Club gegründet'),
  t('community_hero', 'Community Hero', '#9be6b4', 'Community-Ziel'),
  t('champion', 'Champion', '#f2c94c', 'Event-Podium'),
  t('season_champion', 'Season Champion', '#ffd36b', 'Saison-Liga Master+'),
  t('challenger', 'Challenger', '#ec8a6c', 'Freundschafts-Challenges'),
  t('animal_friend', 'Tierfreund', '#f2a7b8', 'Geheim'),
  t('prestige_1', 'Prestige I', '#e98fb0', 'Prestige 1'),
  t('prestige_3', 'Prestige III', '#e98fb0', 'Prestige 3'),
  t('prestige_5', 'Prestige V', '#ffb0d0', 'Prestige 5'),
  t('prestige_10', 'Eternal Legend', '#ffd0e4', 'Prestige 10'),
];

export const TITLE_MAP: Record<string, TitleDef> = Object.fromEntries(TITLES.map((x) => [x.id, x]));

export interface EmoteDef {
  id: string;
  name: string;
  icon: string;
  /** Charakteranimation während des Emotes. */
  anim: 'interact' | 'train' | 'walk' | 'idle' | 'eat';
  /** Standardmässig verfügbar. */
  base?: boolean;
}

export const EMOTES: EmoteDef[] = [
  { id: 'wave', name: 'Winken', icon: 'emote_wave', anim: 'interact', base: true },
  { id: 'thumbs_up', name: 'Daumen hoch', icon: 'emote_thumbs_up', anim: 'idle', base: true },
  { id: 'clap', name: 'Klatschen', icon: 'emote_clap', anim: 'interact', base: true },
  { id: 'cheer', name: 'Jubeln', icon: 'emote_cheer', anim: 'train' },
  { id: 'laugh', name: 'Lachen', icon: 'emote_laugh', anim: 'eat' },
  { id: 'flex', name: 'Flexen', icon: 'emote_flex', anim: 'train' },
  { id: 'dance', name: 'Tanzen', icon: 'emote_dance', anim: 'walk' },
  { id: 'high_five', name: 'High Five', icon: 'emote_high_five', anim: 'interact' },
];

export const EMOTE_MAP: Record<string, EmoteDef> = Object.fromEntries(EMOTES.map((x) => [x.id, x]));

/** Vorgefertigte Kurznachrichten statt freiem Chat (später um moderierten Chat erweiterbar). */
export const QUICK_MESSAGES = [
  'Hallo! 👋',
  'Gutes Training!',
  'Lust auf eine Runde im Park?',
  'Wollen wir zusammen trainieren?',
  'Danke!',
  'Bis später!',
  'Wow, starke Leistung!',
  'Ich bin gleich zurück.',
] as const;

export const TROPHIES: { id: string; name: string; icon: string }[] = [
  { id: 'gold', name: 'Goldpokal', icon: 'trophy_gold' },
  { id: 'legend', name: 'Legenden-Statue', icon: 'trophy_legend' },
  { id: 'bench', name: 'Bankdrück-Trophäe', icon: 'trophy_bronze' },
  { id: 'event', name: 'Event-Medaille', icon: 'trophy_event' },
  { id: 'season', name: 'Saison-Pokal', icon: 'trophy_season' },
  { id: 'prestige', name: 'Prestige-Kristall', icon: 'trophy_silver' },
];
