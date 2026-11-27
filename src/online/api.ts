/**
 * Typisierte Wrapper für alle Backend-RPCs (Postgres-Funktionen in supabase/migrations).
 * Alle kompetitiven/vertrauenswürdigen Aktionen laufen ausschliesslich über diese serverseitigen Funktionen.
 */
import type { Appearance, MapId } from '../types/game';
import { getSupabase } from './client';
import type {
  ActivityKind,
  ClubDetails,
  ClubLeaderboardRow,
  ClubLogo,
  ClubRole,
  ClubSummary,
  CommunityGoal,
  EventInstance,
  EventResults,
  FriendChallenge,
  FriendChallengeMetric,
  GameNotification,
  InvitationKind,
  LeaderboardBoard,
  LeaderboardPage,
  LeaderboardPeriod,
  LeaderboardScope,
  LocalReward,
  MyAccount,
  OnlineChallenges,
  OnlineCounters,
  PlayerStatus,
  PlayerSummary,
  PrivacySettings,
  Profile,
  PublicProfile,
  SeasonOverview,
  SeasonRewardClaim,
  SessionKind,
  SessionParams,
  SessionResultPayload,
  SessionStart,
  SharedActivity,
  SocialOverview,
  SubmitSummary,
  UUID,
  WorldJoin,
} from './types';

/** Ruft eine RPC auf und wirft bei Fehlern einen Error mit dem Backend-Code als message. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const sb = await getSupabase();
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code, details: error.details, hint: error.hint });
  return data as T;
}

// ───────────── Account & Profil ─────────────

export const getMyAccount = () => rpc<MyAccount>('get_my_account');
export const claimUsername = (username: string, displayName: string, appearance: Appearance) =>
  rpc<Profile>('claim_username', { p_username: username, p_display_name: displayName, p_appearance: appearance });
export const updateProfile = (patch: { displayName?: string; appearance?: Appearance; privacy?: PrivacySettings; status?: PlayerStatus; title?: string | null }) =>
  rpc<Profile>('update_profile', {
    p_display_name: patch.displayName ?? null,
    p_appearance: patch.appearance ?? null,
    p_privacy: patch.privacy ?? null,
    p_status: patch.status ?? null,
    // '' = Titel entfernen, null = unverändert
    p_title: patch.title === undefined ? null : patch.title === null ? '' : patch.title,
  });
export const deleteMyAccount = () => rpc<void>('delete_my_account');
export const getPublicProfile = (userId: UUID) => rpc<PublicProfile>('get_public_profile', { p_user_id: userId });
export const searchPlayers = (query: string, limit = 20) => rpc<PlayerSummary[]>('search_players', { p_query: query, p_limit: limit });
export const syncAchievements = (ids: string[]) => rpc<{ verified: string[]; recorded: string[] }>('sync_achievements', { p_ids: ids });
export const syncTitles = (titles: string[]) => rpc<{ granted: string[] }>('sync_titles', { p_titles: titles });
export const getOnlineCounters = () => rpc<OnlineCounters>('get_online_counters');

// ───────────── Social ─────────────

export const getSocial = () => rpc<SocialOverview>('get_social');
export const sendFriendRequest = (to: UUID) => rpc<{ request_id: UUID | null; friendship: boolean }>('send_friend_request', { p_to: to });
export const respondFriendRequest = (requestId: UUID, accept: boolean) => rpc<void>('respond_friend_request', { p_request: requestId, p_accept: accept });
export const cancelFriendRequest = (requestId: UUID) => rpc<void>('cancel_friend_request', { p_request: requestId });
export const removeFriend = (userId: UUID) => rpc<void>('remove_friend', { p_user: userId });
export const blockPlayer = (userId: UUID) => rpc<void>('block_player', { p_user: userId });
export const unblockPlayer = (userId: UUID) => rpc<void>('unblock_player', { p_user: userId });
export const reportPlayer = (userId: UUID, reason: string, details: string, context: Record<string, unknown> = {}) =>
  rpc<{ report_id: UUID }>('report_player', { p_user: userId, p_reason: reason, p_details: details, p_context: context });
export const sendInvitation = (to: UUID, kind: InvitationKind, payload: Record<string, unknown>) =>
  rpc<{ invitation_id: UUID }>('send_invitation', { p_to: to, p_kind: kind, p_payload: payload });
export const respondInvitation = (invitationId: UUID, accept: boolean) =>
  rpc<{ kind: InvitationKind; payload: Record<string, unknown> }>('respond_invitation', { p_invitation: invitationId, p_accept: accept });
export const getNotifications = (limit = 30) => rpc<GameNotification[]>('get_notifications', { p_limit: limit });
export const markNotificationsRead = (ids: UUID[] | null = null) => rpc<void>('mark_notifications_read', { p_ids: ids });

// ───────────── Welt / Räume ─────────────

export const joinWorld = (opts: { friend?: UUID; room?: UUID } = {}) => rpc<WorldJoin>('join_world', { p_friend: opts.friend ?? null, p_room: opts.room ?? null });
export const worldHeartbeat = (room: UUID, map: MapId, status: PlayerStatus, activity: string | null) =>
  rpc<{ ok: boolean; members: number }>('world_heartbeat', { p_room: room, p_map: map, p_status: status, p_activity: activity });
export const leaveWorld = () => rpc<void>('leave_world');

// ───────────── Sessions (servervalidierte Ergebnisse) ─────────────

export const startSession = (kind: SessionKind, params: SessionParams) => rpc<SessionStart>('start_session', { p_kind: kind, p_params: params });
export const submitSession = (sessionId: UUID, result: SessionResultPayload) => rpc<SubmitSummary>('submit_session', { p_session: sessionId, p_result: result });

// ───────────── Ranglisten ─────────────

export const getLeaderboard = (opts: { board: LeaderboardBoard; period?: LeaderboardPeriod; scope?: LeaderboardScope; offset?: number; limit?: number; search?: string }) =>
  rpc<LeaderboardPage>('get_leaderboard', {
    p_board: opts.board,
    p_period: opts.period ?? 'alltime',
    p_scope: opts.scope ?? 'global',
    p_offset: opts.offset ?? 0,
    p_limit: opts.limit ?? 50,
    p_search: opts.search ?? null,
  });
export const getClubLeaderboard = (period: LeaderboardPeriod = 'week', offset = 0, limit = 50) =>
  rpc<{ entries: ClubLeaderboardRow[]; total: number; me: ClubLeaderboardRow | null }>('get_club_leaderboard', { p_period: period, p_offset: offset, p_limit: limit });

// ───────────── Saison & Online-Challenges ─────────────

export const getSeason = () => rpc<SeasonOverview>('get_season');
export const claimSeasonRewards = () => rpc<SeasonRewardClaim>('claim_season_rewards');
export const getOnlineChallenges = () => rpc<OnlineChallenges>('get_online_challenges');
export const claimOnlineChallenge = (templateId: string, periodKey: string) =>
  rpc<{ reward: LocalReward; xp: number; season_points: number }>('claim_online_challenge', { p_template: templateId, p_period: periodKey });

// ───────────── Events ─────────────

export const getEvents = (days = 14) => rpc<EventInstance[]>('get_events', { p_days: days });
export const joinEvent = (instanceId: UUID) => rpc<void>('join_event', { p_instance: instanceId });
export const getEventResults = (instanceId: UUID, limit = 50) => rpc<EventResults>('get_event_results', { p_instance: instanceId, p_limit: limit });
export const claimEventReward = (instanceId: UUID) => rpc<{ rank: number; reward: LocalReward }>('claim_event_reward', { p_instance: instanceId });

// ───────────── Gemeinsame Aktivitäten ─────────────

export const createActivity = (kind: ActivityKind, params: SharedActivity['params']) => rpc<SharedActivity>('create_activity', { p_kind: kind, p_params: params });
export const joinActivity = (activityId: UUID) => rpc<SharedActivity>('join_activity', { p_activity: activityId });
export const leaveActivity = (activityId: UUID) => rpc<void>('leave_activity', { p_activity: activityId });
export const startActivity = (activityId: UUID) => rpc<SharedActivity>('start_activity', { p_activity: activityId });
export const getActivity = (activityId: UUID) => rpc<SharedActivity>('get_activity', { p_activity: activityId });
export const claimActivityReward = (activityId: UUID) => rpc<{ reward: LocalReward }>('claim_activity_reward', { p_activity: activityId });

// ───────────── Freundschafts-Challenges ─────────────

export const createFriendChallenge = (opponent: UUID, metric: FriendChallengeMetric, hours: number) =>
  rpc<FriendChallenge>('create_friend_challenge', { p_opponent: opponent, p_metric: metric, p_hours: hours });
export const respondFriendChallenge = (challengeId: UUID, accept: boolean) => rpc<FriendChallenge>('respond_friend_challenge', { p_challenge: challengeId, p_accept: accept });
export const getFriendChallenges = () => rpc<FriendChallenge[]>('get_friend_challenges');
export const claimFriendChallengeReward = (challengeId: UUID) => rpc<{ reward: LocalReward }>('claim_friend_challenge_reward', { p_challenge: challengeId });

// ───────────── Community ─────────────

export const getCommunityGoals = () => rpc<CommunityGoal[]>('get_community_goals');
export const claimCommunityReward = (goalId: UUID) => rpc<{ reward: LocalReward }>('claim_community_reward', { p_goal: goalId });

// ───────────── Clubs ─────────────

export const createClub = (name: string, tag: string, logo: ClubLogo, description: string, visibility: 'public' | 'private') =>
  rpc<ClubDetails>('create_club', { p_name: name, p_tag: tag, p_logo: logo, p_description: description, p_visibility: visibility });
export const searchClubs = (query = '', limit = 20) => rpc<ClubSummary[]>('search_clubs', { p_query: query, p_limit: limit });
export const getClub = (clubId: UUID) => rpc<ClubDetails>('get_club', { p_club: clubId });
export const joinClub = (clubId: UUID) => rpc<{ status: 'joined' | 'requested' }>('join_club', { p_club: clubId });
export const respondClubRequest = (requestId: UUID, accept: boolean) => rpc<void>('respond_club_request', { p_request: requestId, p_accept: accept });
export const inviteToClub = (userId: UUID) => rpc<{ invitation_id: UUID }>('invite_to_club', { p_user: userId });
export const leaveClub = () => rpc<void>('leave_club');
export const kickClubMember = (userId: UUID) => rpc<void>('kick_club_member', { p_user: userId });
export const setClubRole = (userId: UUID, role: Exclude<ClubRole, 'owner'>) => rpc<void>('set_club_role', { p_user: userId, p_role: role });
export const transferClubOwnership = (userId: UUID) => rpc<void>('transfer_club_ownership', { p_user: userId });
export const disbandClub = () => rpc<void>('disband_club');
export const updateClub = (patch: { description?: string; logo?: ClubLogo; visibility?: 'public' | 'private' }) =>
  rpc<ClubDetails>('update_club', { p_description: patch.description ?? null, p_logo: patch.logo ?? null, p_visibility: patch.visibility ?? null });

// ───────────── Cloud-Speicherstand (Tabelle mit RLS, kein RPC) ─────────────

export interface CloudSaveRow {
  user_id: UUID;
  data: unknown;
  save_version: number;
  saved_at: string;
  updated_at: string;
  device: string | null;
}

export async function fetchCloudSave(): Promise<CloudSaveRow | null> {
  const sb = await getSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await sb.from('player_saves').select('*').eq('user_id', auth.user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CloudSaveRow | null) ?? null;
}

export async function pushCloudSave(data: unknown, saveVersion: number, savedAt: string, device: string): Promise<void> {
  const sb = await getSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) throw new Error('not_authenticated');
  const { error } = await sb
    .from('player_saves')
    .upsert({ user_id: auth.user.id, data, save_version: saveVersion, saved_at: savedAt, device }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message.includes('payload') ? 'payload_too_large' : error.message);
}
