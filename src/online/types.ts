/**
 * Vertrag zwischen Client und Supabase-Backend (RPC-Rückgaben, Tabellenzeilen, Realtime-Nachrichten).
 * Das Backend (supabase/migrations) MUSS exakt diese Formen liefern (snake_case wie in Postgres/JSON).
 */
import type { Appearance, MapId } from '../types/game';

export type UUID = string;
export type ISODate = string;

// ───────────── Profile & Privatsphäre ─────────────

export type OnlineVisibility = 'everyone' | 'friends' | 'nobody';
export type PlayerStatus = 'online' | 'gym' | 'jogging' | 'home' | 'busy' | 'invisible';

export interface PrivacySettings {
  /** Wer meinen Online-Status sehen darf. */
  online_status: OnlineVisibility;
  /** Ob ich in globalen Ranglisten erscheine. */
  show_on_leaderboards: boolean;
  /** Ob Nicht-Freunde Statistiken/Erfolge meines Profils sehen. */
  profile_public: boolean;
  /** Wer mir Freundschaftsanfragen senden darf. */
  friend_requests: 'everyone' | 'nobody';
  /** Wer mich einladen darf (Welt, Training, Challenges, Clubs). */
  invites: OnlineVisibility;
}

export const DEFAULT_PRIVACY: PrivacySettings = {
  online_status: 'friends',
  show_on_leaderboards: true,
  profile_public: true,
  friend_requests: 'everyone',
  invites: 'friends',
};

/** Öffentliche Profildaten (Tabelle public.profiles – enthält NIE E-Mail o. ä.). */
export interface Profile {
  id: UUID;
  username: string;
  display_name: string;
  appearance: Appearance;
  /** Verifiziertes Level (aus serverseitig geprüften Leistungen). */
  level: number;
  verified_xp: number;
  career_tier: string;
  title: string | null;
  prestige: number;
  club_id: UUID | null;
  club_tag: string | null;
  privacy: PrivacySettings;
  status: PlayerStatus;
  play_seconds: number;
  created_at: ISODate;
}

/** Kompakte Spieleransicht für Listen. */
export interface PlayerSummary {
  id: UUID;
  username: string;
  display_name: string;
  appearance: Appearance;
  level: number;
  career_tier: string;
  title: string | null;
  club_tag: string | null;
  prestige: number;
  /** null = Status nicht sichtbar (Privatsphäre). */
  presence: Presence | null;
  relation: Relation;
}

export type Relation = 'self' | 'friend' | 'request_sent' | 'request_received' | 'blocked' | 'none';

export interface Presence {
  online: boolean;
  status: PlayerStatus;
  map: MapId | null;
  room_id: UUID | null;
  last_seen: ISODate | null;
}

export interface PlayerStats {
  verified_xp: number;
  level: number;
  total_sets: number;
  total_reps: number;
  perfect_reps: number;
  laps: number;
  jog_distance: number;
  best_lap_seconds: number | null;
  best_bench: number | null;
  best_lat: number | null;
  best_curl: number | null;
  best_treadmill_distance: number | null;
  best_minigame_score: number | null;
  challenges_completed: number;
  achievements_verified: number;
  shared_activities: number;
  events_joined: number;
  updated_at: ISODate | null;
}

export interface PublicProfile extends PlayerSummary {
  created_at: ISODate;
  play_seconds: number;
  /** null, wenn Profil privat und kein Freund. */
  stats: PlayerStats | null;
  records: { key: string; value: number; achieved_at: ISODate }[] | null;
  achievements: string[] | null;
  season_history: SeasonHistoryEntry[] | null;
  club: ClubSummary | null;
}

export interface MyAccount {
  profile: Profile | null;
  needs_username: boolean;
  stats: PlayerStats | null;
  unread_notifications: number;
  club: ClubSummary | null;
  is_admin: boolean;
  server_time: ISODate;
}

// ───────────── Social ─────────────

export interface FriendRequest {
  id: UUID;
  from: PlayerSummary;
  to: PlayerSummary;
  created_at: ISODate;
}

export interface SocialOverview {
  friends: PlayerSummary[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  blocked: PlayerSummary[];
}

export type InvitationKind = 'join_world' | 'training' | 'jogging' | 'race' | 'challenge' | 'club';

export interface Invitation {
  id: UUID;
  kind: InvitationKind;
  from: PlayerSummary;
  payload: Record<string, unknown>;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  created_at: ISODate;
  expires_at: ISODate;
}

export type NotificationKind =
  | 'friend_request'
  | 'friend_accepted'
  | 'invitation'
  | 'club_invitation'
  | 'club_request'
  | 'club_joined'
  | 'challenge'
  | 'challenge_result'
  | 'event_result'
  | 'season_reward'
  | 'community_goal'
  | 'system';

export interface GameNotification {
  id: UUID;
  kind: NotificationKind;
  payload: Record<string, unknown> & { text?: string; from?: PlayerSummary; invitation_id?: UUID };
  read_at: ISODate | null;
  created_at: ISODate;
}

// ───────────── Welt / Räume ─────────────

export interface WorldJoin {
  room_id: UUID;
  instance_no: number;
  capacity: number;
  members: number;
}

// ───────────── Sessions (servervalidierte Ergebnisse) ─────────────

export type SessionKind = 'training_set' | 'jog_lap' | 'shift' | 'cook';

export interface SessionParams {
  exercise_id?: string;
  load_index?: number;
  recipe_id?: string;
  activity_id?: UUID;
  event_instance_id?: UUID;
  challenge_id?: UUID;
}

export interface SessionStart {
  session_id: UUID;
  started_at: ISODate;
  /** false = Ergebnis wird zwar protokolliert, zählt aber nicht für Ranglisten (z. B. Last noch nicht verifiziert freigeschaltet). */
  verifiable: boolean;
  reason: string | null;
}

export interface SessionResultPayload {
  reps?: number;
  perfect?: number;
  misses?: number;
  distance?: number;
  zone_ratio?: number;
  seconds?: number;
  correct?: number;
  total?: number;
}

export interface SubmitSummary {
  accepted: boolean;
  verified: boolean;
  reason: string | null;
  xp: number;
  level: number;
  level_up: boolean;
  season_points: number;
  new_records: { key: string; value: number }[];
  challenges_completed: string[];
  event: { instance_id: UUID; best: number; improved: boolean } | null;
  activity: { activity_id: UUID; completed: boolean } | null;
  community: { goal_id: UUID; contributed: number }[];
}

// ───────────── Ranglisten ─────────────

export type LeaderboardBoard = 'level' | 'strength' | 'endurance' | 'fastest_lap' | 'minigame' | 'challenges' | 'achievements' | 'season';
export type LeaderboardScope = 'global' | 'friends';
/** 'alltime' | 'season' (aktuelle Saison) | 'week' (aktuelle ISO-Woche) */
export type LeaderboardPeriod = 'alltime' | 'season' | 'week';

export interface LeaderboardRow {
  rank: number;
  player: PlayerSummary;
  value: number;
  /** Zusatzinfo (z. B. Wiederholungen beim Kraftwert). */
  detail: Record<string, unknown> | null;
  updated_at: ISODate;
}

export interface LeaderboardPage {
  board: LeaderboardBoard;
  period: LeaderboardPeriod;
  scope: LeaderboardScope;
  period_key: string;
  entries: LeaderboardRow[];
  total: number;
  me: LeaderboardRow | null;
  updated_at: ISODate | null;
}

// ───────────── Saisons & Online-Challenges ─────────────

export type LeagueId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'champion';

export interface SeasonInfo {
  id: number;
  name: string;
  starts_at: ISODate;
  ends_at: ISODate;
}

export interface SeasonHistoryEntry {
  season_id: number;
  name: string;
  points: number;
  league: LeagueId;
  rank: number | null;
  reward_claimed: boolean;
}

export interface SeasonOverview {
  season: SeasonInfo;
  me: { points: number; league: LeagueId; rank: number | null; next_league: LeagueId | null; next_league_points: number | null };
  leagues: { id: LeagueId; min_points: number; top_percent: number | null }[];
  history: SeasonHistoryEntry[];
  unclaimed_rewards: number;
}

/** Lokal anzuwendende Belohnung (Coins im Einzelspieler-Spielstand, kosmetische Unlocks). */
export interface LocalReward {
  coins: number;
  unlocks: string[];
}

export interface SeasonRewardClaim {
  claimed: { season_id: number; league: LeagueId; reward: LocalReward }[];
}

export interface OnlineChallenge {
  template_id: string;
  period: 'daily' | 'weekly';
  period_key: string;
  title: string;
  description: string;
  metric: string;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  reward: { xp: number; season_points: number; local: LocalReward };
}

export interface OnlineChallenges {
  daily: OnlineChallenge[];
  weekly: OnlineChallenge[];
  daily_resets_at: ISODate;
  weekly_resets_at: ISODate;
}

// ───────────── Events ─────────────

export interface EventInstance {
  id: UUID;
  definition_id: string;
  name: string;
  description: string;
  kind: 'race' | 'strength' | 'cooking' | 'team' | 'festival';
  metric: 'fastest_lap' | 'strength_score' | 'distance' | 'points';
  location: { map: MapId; x: number; y: number; label: string };
  rules: string[];
  starts_at: ISODate;
  ends_at: ISODate;
  status: 'upcoming' | 'active' | 'finished';
  participants: number;
  joined: boolean;
  my_best: number | null;
  my_rank: number | null;
  reward_claimed: boolean;
  rewards: { rank_max: number; reward: LocalReward; title?: string }[];
}

export interface EventResults {
  instance_id: UUID;
  entries: { rank: number; player: PlayerSummary; score: number }[];
  me: { rank: number; score: number } | null;
}

// ───────────── Gemeinsame Aktivitäten & Freundschafts-Challenges ─────────────

export type ActivityKind = 'training' | 'jogging' | 'race';

export interface ActivityParticipant {
  player: PlayerSummary;
  joined_at: ISODate;
  progress: { sets: number; successful_sets: number; reps: number; laps: number; best_lap: number | null; distance: number };
  completed: boolean;
  reward_claimed: boolean;
}

export interface SharedActivity {
  id: UUID;
  kind: ActivityKind;
  host_id: UUID;
  room_id: UUID | null;
  status: 'lobby' | 'running' | 'finished' | 'cancelled';
  params: { exercise_id?: string; target_sets?: number; target_laps?: number; max_participants?: number };
  created_at: ISODate;
  started_at: ISODate | null;
  ends_at: ISODate | null;
  participants: ActivityParticipant[];
  /** Gemeinsames Ziel (Summe), z. B. 12 Sätze oder 6 Runden. */
  group_target: number;
  group_progress: number;
}

export type FriendChallengeMetric = 'reps' | 'lap_time' | 'minigame_score' | 'weekly_points';

export interface FriendChallenge {
  id: UUID;
  metric: FriendChallengeMetric;
  creator: PlayerSummary;
  opponent: PlayerSummary;
  status: 'pending' | 'active' | 'finished' | 'declined' | 'cancelled';
  starts_at: ISODate | null;
  ends_at: ISODate | null;
  creator_score: number | null;
  opponent_score: number | null;
  winner_id: UUID | null;
  reward_claimed: boolean;
}

// ───────────── Community-Ziele ─────────────

export interface CommunityGoal {
  id: UUID;
  title: string;
  description: string;
  metric: 'distance_m' | 'sets' | 'activities' | 'meals';
  target: number;
  progress: number;
  starts_at: ISODate;
  ends_at: ISODate;
  completed_at: ISODate | null;
  my_contribution: number;
  reward: LocalReward;
  reward_claimed: boolean;
  unlock_key: string | null;
}

// ───────────── Clubs ─────────────

export type ClubRole = 'owner' | 'admin' | 'member';

export interface ClubLogo {
  icon: string;
  color: string;
}

export interface ClubSummary {
  id: UUID;
  name: string;
  tag: string;
  logo: ClubLogo;
  description: string;
  visibility: 'public' | 'private';
  level: number;
  xp: number;
  members: number;
  max_members: number;
}

export interface ClubMember {
  player: PlayerSummary;
  role: ClubRole;
  joined_at: ISODate;
  weekly_points: number;
}

export interface ClubDetails {
  club: ClubSummary;
  owner_id: UUID;
  members: ClubMember[];
  my_role: ClubRole | null;
  pending_requests: { id: UUID; player: PlayerSummary; created_at: ISODate }[];
  weekly: { week_key: string; target: number; progress: number; completed: boolean };
}

export interface ClubLeaderboardRow {
  rank: number;
  club: ClubSummary;
  /** Fairer Wert: Durchschnitt der besten 10 aktiven Mitglieder. */
  score: number;
}

// ───────────── Online-Zähler für Achievements ─────────────

export interface OnlineCounters {
  friends: number;
  sharedActivities: number;
  clubFounded: number;
  clubMember: number;
  bestLeague: number;
  eventsJoined: number;
  eventPodiums: number;
  challengesWon: number;
  onlineChallenges: number;
}

// ───────────── Realtime (Broadcast/Presence) ─────────────

/** Presence-Zustand eines Spielers im Raum-Kanal (`room:<room_id>`), max. ~1 Update pro 2 s. */
export interface PresenceState {
  uid: UUID;
  username: string;
  name: string;
  appearance: Appearance;
  level: number;
  tier: string;
  title: string | null;
  club_tag: string | null;
  prestige: number;
  map: MapId;
  status: PlayerStatus;
  /** Sichtbare Aktivität, z. B. "train:bench_press" oder "jog". */
  activity: string | null;
  joined_at: number;
}

/** Positions-Broadcast im Kartenkanal (`room:<room_id>:<map>`), Event 'pos'. Bewusst kurz gehalten. */
export interface PosMessage {
  u: UUID;
  /** Pixel */
  x: number;
  y: number;
  /** 0 down, 1 left, 2 right, 3 up */
  f: 0 | 1 | 2 | 3;
  /** Animation: i idle, w walk, r run, t train, s sit */
  a: 'i' | 'w' | 'r' | 't' | 's';
  /** Sender-Zeitstempel (ms) */
  t: number;
}

export interface EmoteMessage {
  u: UUID;
  e: string;
  /** optionale vorgefertigte Kurznachricht (Index in QUICK_MESSAGES) */
  q?: number;
}
