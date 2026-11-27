-- FitTown 2.0 – Rechte (immer als letzte Migration ausführen).
-- Supabase vergibt standardmässig ALLE Rechte an anon/authenticated. Wir entziehen sie und erlauben gezielt:
--  * Lesen eigener Zeilen (RLS) in wenigen Tabellen, Schreiben nur in player_saves.
--  * Ausführen der öffentlichen API-Funktionen nur für authenticated.
-- Interne Funktionen (Präfix _) sind für anon/authenticated nicht ausführbar.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Künftige Objekte (z. B. neue Migrationen) ebenfalls nicht automatisch freigeben.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

-- Direktzugriff (zusätzlich durch RLS auf eigene Zeilen beschränkt)
grant select, insert, update, delete on public.player_saves to authenticated;
grant select on public.profiles, public.player_stats, public.player_records, public.notifications,
  public.room_members, public.player_titles, public.player_achievements, public.game_sessions,
  public.reward_transactions to authenticated;

-- Service-Role (nur Server/Tests) behält Vollzugriff.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Öffentliche API (siehe src/online/api.ts)
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'get_my_account()',
    'claim_username(text, text, jsonb)',
    'update_profile(text, jsonb, jsonb, text, text)',
    'delete_my_account()',
    'get_public_profile(uuid)',
    'search_players(text, int)',
    'sync_achievements(text[])',
    'sync_titles(text[])',
    'get_online_counters()',
    'get_social()',
    'send_friend_request(uuid)',
    'respond_friend_request(uuid, boolean)',
    'cancel_friend_request(uuid)',
    'remove_friend(uuid)',
    'block_player(uuid)',
    'unblock_player(uuid)',
    'report_player(uuid, text, text, jsonb)',
    'send_invitation(uuid, text, jsonb)',
    'respond_invitation(uuid, boolean)',
    'get_notifications(int)',
    'mark_notifications_read(uuid[])',
    'join_world(uuid, uuid)',
    'world_heartbeat(uuid, text, text, text)',
    'leave_world()',
    'start_session(text, jsonb)',
    'submit_session(uuid, jsonb)',
    'get_leaderboard(text, text, text, int, int, text)',
    'get_club_leaderboard(text, int, int)',
    'get_season()',
    'claim_season_rewards()',
    'get_online_challenges()',
    'claim_online_challenge(text, text)',
    'get_events(int)',
    'join_event(uuid)',
    'get_event_results(uuid, int)',
    'claim_event_reward(uuid)',
    'create_activity(text, jsonb)',
    'join_activity(uuid)',
    'leave_activity(uuid)',
    'start_activity(uuid)',
    'get_activity(uuid)',
    'claim_activity_reward(uuid)',
    'create_friend_challenge(uuid, text, int)',
    'respond_friend_challenge(uuid, boolean)',
    'get_friend_challenges()',
    'claim_friend_challenge_reward(uuid)',
    'get_community_goals()',
    'claim_community_reward(uuid)',
    'create_club(text, text, jsonb, text, text)',
    'search_clubs(text, int)',
    'get_club(uuid)',
    'join_club(uuid)',
    'respond_club_request(uuid, boolean)',
    'invite_to_club(uuid)',
    'leave_club()',
    'kick_club_member(uuid)',
    'set_club_role(uuid, text)',
    'transfer_club_ownership(uuid)',
    'disband_club()',
    'update_club(text, jsonb, text)',
    'admin_list_reports(text, int)',
    'admin_resolve_report(uuid, text)'
  ] loop
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end;
$$;
