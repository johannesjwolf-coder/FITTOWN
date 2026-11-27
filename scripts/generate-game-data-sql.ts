/**
 * Erzeugt supabase/migrations/20261127100900_game_data.sql aus den Spieldaten in src/data.
 * So bleiben Server-Validierung (Übungen, Rezepte, Achievements, Titel) und Client synchron.
 *
 *   npm run db:gen
 *
 * Danach `npx supabase db reset` (lokal) bzw. `npx supabase db push` (Produktion).
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES } from '../src/data/exercises';
import { RECIPES } from '../src/data/recipes';
import { ACHIEVEMENTS, TITLES } from '../src/data/achievements';

// Optionales Argument: Zielpfad (für Folge-Migrationen in Produktion, z. B. supabase/migrations/<zeit>_game_data_update.sql)
const OUT = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../supabase/migrations/20261127100900_game_data.sql', import.meta.url));

const lit = (v: unknown): string => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return `'${String(v).replace(/'/g, "''")}'`;
};
const json = (v: unknown) => `${lit(JSON.stringify(v))}::jsonb`;

/** Client-Kennzahl → serverseitige Statistik (nur diese sind verifizierbar). */
const METRIC_TO_STAT: Record<string, string> = {
  level: 'level',
  totalSets: 'total_sets',
  totalReps: 'total_reps',
  perfectReps: 'perfect_reps',
  bestBench: 'best_bench',
  bestLat: 'best_lat',
  bestCurl: 'best_curl',
  laps: 'laps',
  jogDistance: 'jog_distance',
  bestLapSeconds: 'best_lap_seconds',
  treadmillDistance: 'best_treadmill_distance',
  shifts: 'shifts',
  mealsCooked: 'meals_cooked',
};
const ONLINE_TO_STAT: Record<string, string> = {
  friends: 'friends',
  sharedActivities: 'shared_activities',
  clubFounded: 'clubs_founded',
  eventPodiums: 'event_podiums',
  eventsJoined: 'events_joined',
  bestLeague: 'best_league',
  challengesWon: 'challenges_won',
  onlineChallenges: 'online_challenges',
};

type Rule = { stat: string; op?: '>=' | '<='; value: number } | { all: Rule[] } | { grant: string };

function achievementRule(a: (typeof ACHIEVEMENTS)[number]): Rule | null {
  if (a.online) {
    const stat = ONLINE_TO_STAT[a.online.metric];
    return stat ? { stat, value: a.online.value } : null;
  }
  const reqs = a.requirements ?? [];
  if (!reqs.length) return null;
  const parts: Rule[] = [];
  for (const r of reqs) {
    const stat = METRIC_TO_STAT[r.metric];
    if (!stat) return null;
    parts.push({ stat, op: r.op ?? '>=', value: r.value });
  }
  return parts.length === 1 ? parts[0] : { all: parts };
}

/** Titel, die der Server nur nach eigener Prüfung vergibt (kompetitiv/prestigeträchtig). */
const TITLE_RULES: Record<string, Rule> = {
  bronze_athlete: { stat: 'level', value: 10 },
  silver_athlete: { stat: 'level', value: 20 },
  gold_athlete: { stat: 'level', value: 35 },
  platinum_athlete: { stat: 'level', value: 50 },
  diamond_athlete: { stat: 'level', value: 75 },
  fittown_legend: { stat: 'level', value: 100 },
  iron_warrior: { stat: 'total_sets', value: 300 },
  centurion: { stat: 'best_bench', value: 100 },
  speedster: { stat: 'best_lap_seconds', op: '<=', value: 18 },
  marathon_master: { stat: 'jog_distance', value: 42195 },
  social_butterfly: { stat: 'friends', value: 5 },
  team_player: { stat: 'shared_activities', value: 3 },
  club_founder: { stat: 'clubs_founded', value: 1 },
  challenger: { stat: 'challenges_won', value: 5 },
  champion: { grant: 'event' },
  season_champion: { grant: 'season' },
  community_hero: { grant: 'community' },
  prestige_1: { stat: 'level', value: 100 },
  prestige_3: { stat: 'level', value: 120 },
  prestige_5: { stat: 'level', value: 140 },
  prestige_10: { stat: 'level', value: 150 },
};

const DAILY_REWARD = { xp: 40, season_points: 30, local: { coins: 25, unlocks: [] as string[] } };
const WEEKLY_REWARD = { xp: 150, season_points: 120, local: { coins: 100, unlocks: [] as string[] } };

const CHALLENGES = [
  { id: 'd_sets', period: 'daily', title: 'Fleissig trainiert', description: 'Schaffe 6 erfolgreiche Trainingssätze.', metric: 'sets_success', target: 6 },
  { id: 'd_laps', period: 'daily', title: 'Drei Runden', description: 'Laufe 3 Runden im Park.', metric: 'laps', target: 3 },
  { id: 'd_variety', period: 'daily', title: 'Abwechslung', description: 'Trainiere 2 verschiedene Übungen.', metric: 'distinct_exercises', target: 2 },
  { id: 'd_cook', period: 'daily', title: 'Selbst gekocht', description: 'Koche eine Mahlzeit.', metric: 'cook', target: 1 },
  { id: 'd_shift', period: 'daily', title: 'Mit anpacken', description: 'Arbeite eine Schicht im Supermarkt.', metric: 'shift', target: 1 },
  { id: 'd_perfect', period: 'daily', title: 'Saubere Technik', description: 'Schaffe 15 perfekte Wiederholungen.', metric: 'perfect_reps', target: 15 },
  { id: 'w_variety', period: 'weekly', title: 'Allrounder der Woche', description: 'Mache 4 verschiedene Aktivitäten: Training, Joggen, Arbeiten, Kochen.', metric: 'distinct_kinds', target: 4 },
  { id: 'w_sets', period: 'weekly', title: 'Trainingswoche', description: 'Schaffe 40 erfolgreiche Trainingssätze.', metric: 'sets_success', target: 40 },
  { id: 'w_distance', period: 'weekly', title: 'Kilometerfresser', description: 'Laufe insgesamt 5000 Meter.', metric: 'distance_m', target: 5000 },
  { id: 'w_event', period: 'weekly', title: 'Dabei sein', description: 'Nimm an einem Event teil.', metric: 'event_join', target: 1 },
  { id: 'w_shared', period: 'weekly', title: 'Gemeinsam stark', description: 'Schliesse eine gemeinsame Aktivität ab.', metric: 'shared_activity', target: 1 },
  { id: 'w_points', period: 'weekly', title: 'Punktesammler', description: 'Sammle 300 Saisonpunkte.', metric: 'season_points', target: 300 },
];

const EVENT_REWARDS = [
  { rank_max: 1, reward: { coins: 300, unlocks: ['title:champion', 'trophy:event'] }, title: 'champion' },
  { rank_max: 3, reward: { coins: 150, unlocks: ['trophy:event'] } },
  { rank_max: 10, reward: { coins: 75, unlocks: [] } },
  { rank_max: 1000000, reward: { coins: 25, unlocks: [] } },
];

const EVENTS = [
  {
    id: 'fittown_marathon',
    name: 'FitTown-Marathon',
    description: 'Das Laufwochenende im Park: Wer sammelt die meisten Meter auf der Laufbahn?',
    kind: 'race',
    metric: 'distance',
    location: { map: 'park', x: 21, y: 23, label: 'Laufbahn im Park' },
    rules: [
      'Melde dich an und laufe Runden im Park (Zeitmessung am Startschild).',
      'Jede gültige Runde zählt 400 m.',
      'Gewertet wird die gesamte Strecke während des Events.',
      'Runden werden serverseitig geprüft (Mindestzeit pro Runde).',
    ],
    schedule: { weekday: 5, start_hour: 12, duration_hours: 58 },
  },
  {
    id: 'bench_championship',
    name: 'Bankdrück-Championship',
    description: 'Wer drückt die beste Leistung? Gewertet wird das geschätzte Maximalgewicht (1RM) eines erfolgreichen Satzes.',
    kind: 'strength',
    metric: 'strength_score',
    location: { map: 'gym', x: 3, y: 5, label: 'Bankdrückstation im Studio' },
    rules: [
      'Melde dich an und trainiere Bankdrücken im Studio.',
      'Nur erfolgreiche Sätze mit verifizierter Last zählen.',
      'Wertung: Last × (1 + Wiederholungen / 30).',
    ],
    schedule: { weekday: 2, start_hour: 12, duration_hours: 58 },
  },
];

const COMMUNITY = [
  {
    slug: 'run_10000km',
    title: 'Gemeinsam 10 000 km',
    description: 'Die ganze Stadt läuft zusammen 10 000 virtuelle Kilometer – jede Runde zählt.',
    metric: 'distance_m',
    target: 10_000_000,
    starts_at: '2026-01-01T00:00:00Z',
    ends_at: '2027-12-31T23:59:59Z',
    reward: { coins: 200, unlocks: ['title:community_hero'] },
    unlock_key: 'community:marathon_arch',
  },
  {
    slug: 'garden_sets',
    title: 'Neuer Stadtpark',
    description: 'Sammelt gemeinsam 2000 erfolgreiche Trainingssätze – dann wird der Stadtgarten erweitert.',
    metric: 'sets',
    target: 2000,
    starts_at: '2026-01-01T00:00:00Z',
    ends_at: '2027-12-31T23:59:59Z',
    reward: { coins: 150, unlocks: ['title:community_hero'] },
    unlock_key: 'community:garden',
  },
  {
    slug: 'cooking_together',
    title: 'Gemeinsam kochen',
    description: 'Kocht gemeinsam 500 Mahlzeiten für einen neuen Marktstand.',
    metric: 'meals',
    target: 500,
    starts_at: '2026-01-01T00:00:00Z',
    ends_at: '2027-12-31T23:59:59Z',
    reward: { coins: 100, unlocks: [] },
    unlock_key: 'community:market_stand',
  },
];

const out: string[] = [];
out.push('-- AUTOMATISCH GENERIERT von scripts/generate-game-data-sql.ts – nicht von Hand bearbeiten.');
out.push('-- Spieldaten für die serverseitige Validierung (Übungen, Rezepte, Titel, Achievements, Challenges, Events, Community-Ziele).');
out.push('');

for (const e of EXERCISES) {
  out.push(
    `insert into public.game_exercises (id, name, skill, reps_per_set, loads, xp_per_rep, skill_xp_per_rep, minigame) values (${[
      lit(e.id),
      lit(e.name),
      lit(e.skill),
      lit(e.repsPerSet),
      json(e.loads),
      lit(e.xpPerRep),
      lit(e.skillXpPerRep),
      lit(e.minigame),
    ].join(', ')}) on conflict (id) do update set name = excluded.name, skill = excluded.skill, reps_per_set = excluded.reps_per_set, loads = excluded.loads, xp_per_rep = excluded.xp_per_rep, skill_xp_per_rep = excluded.skill_xp_per_rep, minigame = excluded.minigame;`,
  );
}
out.push('');
for (const r of RECIPES) {
  out.push(`insert into public.game_recipes (id, name, xp) values (${lit(r.id)}, ${lit(r.name)}, ${lit(r.xp)}) on conflict (id) do update set name = excluded.name, xp = excluded.xp;`);
}
out.push('');
for (const t of TITLES) {
  const rule = TITLE_RULES[t.id] ?? null;
  out.push(
    `insert into public.game_titles (id, name, verifiable, rule) values (${lit(t.id)}, ${lit(t.name)}, ${lit(Boolean(rule))}, ${rule ? json(rule) : 'null'}) on conflict (id) do update set name = excluded.name, verifiable = excluded.verifiable, rule = excluded.rule;`,
  );
}
out.push('');
for (const a of ACHIEVEMENTS) {
  const rule = achievementRule(a);
  out.push(
    `insert into public.achievements_server (id, name, verifiable, rule) values (${lit(a.id)}, ${lit(a.name)}, ${lit(Boolean(rule))}, ${rule ? json(rule) : 'null'}) on conflict (id) do update set name = excluded.name, verifiable = excluded.verifiable, rule = excluded.rule;`,
  );
}
out.push('');
for (const c of CHALLENGES) {
  const reward = c.period === 'daily' ? DAILY_REWARD : WEEKLY_REWARD;
  out.push(
    `insert into public.challenge_templates (id, period, title, description, metric, target, reward) values (${[c.id, c.period, c.title, c.description, c.metric].map(lit).join(', ')}, ${c.target}, ${json(reward)}) on conflict (id) do update set period = excluded.period, title = excluded.title, description = excluded.description, metric = excluded.metric, target = excluded.target, reward = excluded.reward;`,
  );
}
out.push('');
for (const e of EVENTS) {
  out.push(
    `insert into public.event_definitions (id, name, description, kind, metric, location, rules, schedule, rewards) values (${[e.id, e.name, e.description, e.kind, e.metric].map(lit).join(', ')}, ${json(e.location)}, ${json(e.rules)}, ${json(e.schedule)}, ${json(EVENT_REWARDS)}) on conflict (id) do update set name = excluded.name, description = excluded.description, kind = excluded.kind, metric = excluded.metric, location = excluded.location, rules = excluded.rules, schedule = excluded.schedule, rewards = excluded.rewards;`,
  );
}
out.push('');
for (const g of COMMUNITY) {
  out.push(
    `insert into public.community_goals (slug, title, description, metric, target, starts_at, ends_at, reward, unlock_key) values (${[g.slug, g.title, g.description, g.metric].map(lit).join(', ')}, ${g.target}, ${lit(g.starts_at)}, ${lit(g.ends_at)}, ${json(g.reward)}, ${lit(g.unlock_key)}) on conflict (slug) do update set title = excluded.title, description = excluded.description, metric = excluded.metric, target = excluded.target, starts_at = excluded.starts_at, ends_at = excluded.ends_at, reward = excluded.reward, unlock_key = excluded.unlock_key;`,
  );
}
out.push('');

writeFileSync(OUT, out.join('\n'));
console.log(`Geschrieben: ${OUT} (${out.length} Zeilen)`);
