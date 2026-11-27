/**
 * Formatierung und Beschriftungen für Online-/Karriere-Ansichten.
 */
import { ACHIEVEMENTS, EMOTE_MAP, TITLE_MAP } from '../../data/achievements';
import { CAREER_TIERS, MILESTONES, PRESTIGE_CONFIG, type CareerMetric, type Requirement } from '../../data/career';
import type { LeaderboardBoard, LeagueId, PlayerStatus, PlayerSummary, Presence } from '../../online/types';

export const STATUS_LABELS: Record<PlayerStatus, string> = {
  online: 'Online',
  gym: 'Im Gym',
  jogging: 'Beim Joggen',
  home: 'Zuhause',
  busy: 'Beschäftigt',
  invisible: 'Unsichtbar',
};

export const MAP_LABELS: Record<string, string> = { town: 'Stadt', home: 'Zuhause', gym: 'Fitnessstudio', market: 'Supermarkt', park: 'Park' };

export function presenceText(p: Presence | null): { text: string; online: boolean } {
  if (!p) return { text: 'Status verborgen', online: false };
  if (!p.online) return { text: p.last_seen ? `Offline · ${relativeTime(p.last_seen)}` : 'Offline', online: false };
  const where = p.map && p.status === 'online' ? ` · ${MAP_LABELS[p.map] ?? p.map}` : '';
  return { text: `${STATUS_LABELS[p.status] ?? 'Online'}${where}`, online: true };
}

export function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Math.round((Date.now() - t) / 1000);
  const future = diff < 0;
  const s = Math.abs(diff);
  let v: string;
  if (s < 60) v = 'wenigen Sekunden';
  else if (s < 3600) v = `${Math.floor(s / 60)} Min.`;
  else if (s < 86400) v = `${Math.floor(s / 3600)} Std.`;
  else v = `${Math.floor(s / 86400)} ${Math.floor(s / 86400) === 1 ? 'Tag' : 'Tagen'}`;
  return future ? `in ${v}` : `vor ${v}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '–';
  return d.toLocaleString('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return 'jetzt';
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const min = m % 60;
  if (d > 0) return `${d} T ${h} Std.`;
  if (h > 0) return `${h} Std. ${min} Min.`;
  return `${min} Min.`;
}

export function formatPlaySeconds(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} Std. ${m} Min.` : `${m} Min.`;
}

export const LEAGUE_NAMES: Record<LeagueId, string> = {
  bronze: 'Bronze',
  silver: 'Silber',
  gold: 'Gold',
  platinum: 'Platin',
  diamond: 'Diamant',
  master: 'Master',
  champion: 'Champion',
};

export const BOARD_INFO: Record<LeaderboardBoard | 'clubs', { label: string; icon: string; unit: string; hint: string }> = {
  level: { label: 'Level', icon: 'xp', unit: 'XP', hint: 'Verifizierte Erfahrung aus servergeprüften Leistungen' },
  strength: { label: 'Kraft', icon: 'strength', unit: 'kg', hint: 'Geschätztes Maximalgewicht beim Bankdrücken (verifiziert)' },
  endurance: { label: 'Ausdauer', icon: 'endurance', unit: 'm', hint: 'Bester Laufband-Satz in Metern' },
  fastest_lap: { label: 'Schnellste Runde', icon: 'shoe', unit: 's', hint: 'Schnellste verifizierte Parkrunde (400 m)' },
  minigame: { label: 'Minigame', icon: 'star', unit: 'Pkt.', hint: 'Beste Satzwertung in einem Trainings-Minigame' },
  challenges: { label: 'Challenges', icon: 'medal', unit: '', hint: 'Abgeschlossene Online-Challenges & gewonnene Duelle' },
  achievements: { label: 'Achievements', icon: 'trophy', unit: '', hint: 'Vom Server verifizierte Achievements' },
  season: { label: 'Saison', icon: 'season', unit: 'Pkt.', hint: 'Saisonpunkte der aktuellen Saison' },
  clubs: { label: 'Clubs', icon: 'club', unit: 'Pkt.', hint: 'Fairer Wert: Durchschnitt der besten 10 Mitglieder' },
};

export function formatBoardValue(board: LeaderboardBoard, value: number, detail: Record<string, unknown> | null): string {
  switch (board) {
    case 'level': {
      const lvl = typeof detail?.level === 'number' ? detail.level : null;
      return lvl !== null ? `Lv ${lvl} · ${Math.round(value).toLocaleString('de-CH')} XP` : `${Math.round(value).toLocaleString('de-CH')} XP`;
    }
    case 'strength': {
      const load = detail?.load;
      const reps = detail?.reps;
      return `${value.toFixed(1)} kg${typeof load === 'number' && typeof reps === 'number' ? ` (${load} kg × ${reps})` : ''}`;
    }
    case 'endurance':
      return `${Math.round(value).toLocaleString('de-CH')} m`;
    case 'fastest_lap':
      return `${value.toFixed(1)} s`;
    default:
      return Math.round(value).toLocaleString('de-CH');
  }
}

export const METRIC_LABELS: Record<CareerMetric, { label: string; unit?: string }> = {
  level: { label: 'Level' },
  totalSets: { label: 'Trainingssätze' },
  totalReps: { label: 'Wiederholungen' },
  perfectReps: { label: 'Perfekte Wiederholungen' },
  bestBench: { label: 'Bankdrücken', unit: 'kg' },
  bestLat: { label: 'Latzug', unit: 'kg' },
  bestCurl: { label: 'Bizepscurls', unit: 'kg' },
  strengthLevel: { label: 'Kraft-Level' },
  enduranceLevel: { label: 'Ausdauer-Level' },
  mobilityLevel: { label: 'Beweglichkeit-Level' },
  cookingLevel: { label: 'Kochen-Level' },
  upperBodyLevel: { label: 'Ø Oberkörper-Level' },
  minMuscleLevel: { label: 'Schwächste Muskelgruppe' },
  laps: { label: 'Runden im Park' },
  jogDistance: { label: 'Laufstrecke', unit: 'm' },
  bestLapSeconds: { label: 'Beste Runde', unit: 's' },
  mostLapsInRun: { label: 'Runden in einem Lauf' },
  treadmillDistance: { label: 'Laufband-Satz', unit: 'm' },
  distinctExercises: { label: 'Verschiedene Übungen' },
  sessions: { label: 'Trainingseinheiten' },
  stretches: { label: 'Dehnen' },
  benchRests: { label: 'Pausen auf der Bank' },
  mealsCooked: { label: 'Gekochte Mahlzeiten' },
  distinctRecipes: { label: 'Verschiedene Rezepte' },
  mealsEaten: { label: 'Gegessene Mahlzeiten' },
  questsClaimed: { label: 'Quest-Belohnungen' },
  placesVisited: { label: 'Entdeckte Orte' },
  npcsTalked: { label: 'Gespräche' },
  daysPlayed: { label: 'Spieltage' },
  coinsEarned: { label: 'Verdiente Coins' },
  coinsHeld: { label: 'Coins im Besitz' },
  shifts: { label: 'Schichten' },
  perfectShifts: { label: 'Perfekte Schichten' },
  itemsBought: { label: 'Gekaufte Artikel' },
  walkedKm: { label: 'Zu Fuss', unit: 'km' },
  achievements: { label: 'Achievements' },
  animalsPetted: { label: 'Gestreichelte Tiere' },
  milestones: { label: 'Meilensteine' },
};

export function requirementText(r: Requirement, current: number): string {
  const info = METRIC_LABELS[r.metric];
  const unit = info.unit ? ` ${info.unit}` : '';
  if (r.op === '<=') return `${info.label} ≤ ${r.value}${unit} (aktuell ${current > 0 ? `${current}${unit}` : '–'})`;
  return `${info.label}: ${Math.min(current, r.value).toLocaleString('de-CH')} / ${r.value.toLocaleString('de-CH')}${unit}`;
}

/** Woher stammt ein Unlock-Key (title:/style:/emote:/trophy:/frame:)? */
export function unlockSource(key: string): string | null {
  for (const t of CAREER_TIERS) if (t.reward.unlocks?.includes(key)) return `Karrierestufe ${t.name}`;
  for (const m of MILESTONES) if (m.reward.unlocks?.includes(key)) return `Meilenstein „${m.title}“`;
  for (const a of ACHIEVEMENTS) if (a.reward.unlocks?.includes(key)) return a.hidden ? 'Geheimes Achievement' : `Achievement „${a.name}“`;
  for (const r of PRESTIGE_CONFIG.rewards) if ((r.unlocks as readonly string[]).includes(key)) return `Prestige ${r.prestige}`;
  if (key.startsWith('frame:season_')) return 'Saisonbelohnung';
  if (key === 'title:season_champion' || key === 'trophy:season') return 'Saison: Liga Master+';
  if (key === 'title:champion' || key === 'trophy:event') return 'Event-Podium';
  if (key === 'title:community_hero') return 'Community-Ziel';
  if (key.startsWith('style:')) {
    const id = key.slice(6);
    if (id === 'hoodie' || id === 'wristband') return 'Quest „Auf dem Weg“ / Level 3';
    if (id === 'runners') return 'Quest „Frische Luft“';
  }
  return null;
}

export const titleName = (id: string | null | undefined) => (id ? (TITLE_MAP[id]?.name ?? id) : null);
export const titleColor = (id: string | null | undefined) => (id ? (TITLE_MAP[id]?.color ?? '#f7d774') : undefined);
export const emoteName = (id: string) => EMOTE_MAP[id]?.name ?? id;

export const PROFILE_FRAMES: { id: string; name: string; color: string }[] = [
  { id: 'prestige', name: 'Prestige-Rahmen', color: '#e98fb0' },
  { id: 'season_silver', name: 'Saison Silber', color: '#c4cbd3' },
  { id: 'season_gold', name: 'Saison Gold', color: '#f2c94c' },
  { id: 'season_platinum', name: 'Saison Platin', color: '#8fd3d0' },
  { id: 'season_diamond', name: 'Saison Diamant', color: '#8fb8e8' },
  { id: 'season_champion', name: 'Saison Champion', color: '#f2a03c' },
];

export const displayName = (p: Pick<PlayerSummary, 'display_name' | 'username'>) => p.display_name || p.username;
