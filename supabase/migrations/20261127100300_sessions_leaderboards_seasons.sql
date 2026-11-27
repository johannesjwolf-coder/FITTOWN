-- FitTown 2.0 – Servervalidierte Sessions, verifizierte Statistiken, Ranglisten, Saisons, Online-Challenges,
-- Achievements und Titel.

-- ───────────────────────────── Spieldaten (aus src/data generiert, siehe *_game_data.sql) ─────────────────────────────

create table public.game_exercises (
  id text primary key,
  name text not null,
  skill text not null,
  reps_per_set int not null check (reps_per_set > 0),
  loads jsonb not null,
  xp_per_rep int not null,
  skill_xp_per_rep int not null,
  minigame text not null check (minigame in ('timing', 'rhythm', 'endurance', 'sorting'))
);
alter table public.game_exercises enable row level security;

create table public.game_recipes (
  id text primary key,
  name text not null,
  xp int not null default 10
);
alter table public.game_recipes enable row level security;

create table public.game_titles (
  id text primary key,
  name text not null,
  -- verifiable = nur durch Serverregeln vergebbar; sonst darf der Client den (kosmetischen) Titel synchronisieren.
  verifiable boolean not null default false,
  rule jsonb
);
alter table public.game_titles enable row level security;

create table public.player_titles (
  user_id uuid not null references auth.users (id) on delete cascade,
  title_id text not null references public.game_titles (id) on delete cascade,
  source text not null default 'sync',
  unlocked_at timestamptz not null default now(),
  primary key (user_id, title_id)
);
alter table public.player_titles enable row level security;
create policy player_titles_select_own on public.player_titles for select to authenticated using (user_id = (select auth.uid()));

create table public.achievements_server (
  id text primary key,
  name text not null,
  verifiable boolean not null default false,
  rule jsonb
);
alter table public.achievements_server enable row level security;

create table public.player_achievements (
  user_id uuid not null references auth.users (id) on delete cascade,
  achievement_id text not null references public.achievements_server (id) on delete cascade,
  verified boolean not null default false,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);
alter table public.player_achievements enable row level security;
create policy player_achievements_select_own on public.player_achievements for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────────── Sessions ─────────────────────────────

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('training_set', 'jog_lap', 'shift', 'cook')),
  params jsonb not null default '{}'::jsonb,
  verifiable boolean not null default true,
  verify_reason text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'open' check (status in ('open', 'completed', 'rejected', 'expired')),
  result jsonb,
  summary jsonb
);
create index game_sessions_user_idx on public.game_sessions (user_id, started_at desc);
create index game_sessions_open_idx on public.game_sessions (user_id) where status = 'open';
alter table public.game_sessions enable row level security;
create policy game_sessions_select_own on public.game_sessions for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────────── Ranglisten ─────────────────────────────

create table public.leaderboard_entries (
  board text not null check (board in ('level', 'strength', 'endurance', 'fastest_lap', 'minigame', 'challenges', 'achievements', 'season')),
  period_key text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  value numeric not null,
  detail jsonb,
  updated_at timestamptz not null default now(),
  primary key (board, period_key, user_id)
);
create index leaderboard_rank_idx on public.leaderboard_entries (board, period_key, value desc, updated_at);
create index leaderboard_user_idx on public.leaderboard_entries (user_id);
alter table public.leaderboard_entries enable row level security;

-- ───────────────────────────── Saisons ─────────────────────────────

create table public.seasons (
  id int primary key,
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);
alter table public.seasons enable row level security;

create table public.season_scores (
  season_id int not null references public.seasons (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  points int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (season_id, user_id)
);
create index season_scores_rank_idx on public.season_scores (season_id, points desc, updated_at);
alter table public.season_scores enable row level security;

-- ───────────────────────────── Online-Challenges ─────────────────────────────

create table public.challenge_templates (
  id text primary key,
  period text not null check (period in ('daily', 'weekly')),
  title text not null,
  description text not null,
  metric text not null,
  target int not null check (target > 0),
  reward jsonb not null,
  active boolean not null default true
);
alter table public.challenge_templates enable row level security;

create table public.challenge_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  template_id text not null references public.challenge_templates (id) on delete cascade,
  period_key text not null,
  progress int not null default 0,
  meta jsonb not null default '[]'::jsonb,
  completed_at timestamptz,
  claimed_at timestamptz,
  primary key (user_id, template_id, period_key)
);
alter table public.challenge_progress enable row level security;

-- ───────────────────────────── Hilfsfunktionen ─────────────────────────────

create or replace function public._ensure_season()
returns public.seasons language plpgsql security definer set search_path = public as $$
declare
  epoch timestamptz := public._cfg_text('season_epoch', '2026-01-05T00:00:00Z')::timestamptz;
  len_days int := public._cfg_num('season_length_days', 30)::int;
  sid int;
  s public.seasons;
begin
  sid := greatest(floor(extract(epoch from (now() - epoch)) / (len_days * 86400.0))::int + 1, 1);
  insert into public.seasons (id, name, starts_at, ends_at)
  values (sid, 'Saison ' || sid, epoch + make_interval(days => (sid - 1) * len_days), epoch + make_interval(days => sid * len_days))
  on conflict (id) do nothing;
  select * into s from public.seasons where id = sid;
  return s;
end;
$$;

create or replace function public._league_index(p_league text)
returns int language sql immutable as $$
  select case p_league
    when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 when 'platinum' then 4
    when 'diamond' then 5 when 'master' then 6 when 'champion' then 7 else 0 end;
$$;

create or replace function public._league_for(p_points numeric, p_rank int)
returns text language sql immutable as $$
  select case
    when p_points >= 4500 and p_rank is not null and p_rank <= 10 then 'champion'
    when p_points >= 4500 then 'master'
    when p_points >= 2800 then 'diamond'
    when p_points >= 1600 then 'platinum'
    when p_points >= 800 then 'gold'
    when p_points >= 300 then 'silver'
    else 'bronze'
  end;
$$;

create or replace function public._season_rank(p_season int, p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when s.points > 0 then (
    select count(*)::int + 1 from public.season_scores o
    where o.season_id = p_season and (o.points > s.points or (o.points = s.points and o.updated_at < s.updated_at))
  ) end
  from public.season_scores s where s.season_id = p_season and s.user_id = p_user;
$$;

create or replace function public._season_history(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'season_id', se.id,
    'name', se.name,
    'points', sc.points,
    'league', public._league_for(sc.points, public._season_rank(se.id, p_user)),
    'rank', public._season_rank(se.id, p_user),
    'reward_claimed', exists (select 1 from public.reward_transactions t where t.user_id = p_user and t.source = 'season' and t.source_key = se.id::text)
  ) order by se.id desc), '[]'::jsonb)
  from public.season_scores sc join public.seasons se on se.id = sc.season_id
  where sc.user_id = p_user and se.ends_at <= now() and sc.points > 0;
$$;

-- Schreibt einen Ranglistenwert. Modi: max, min, add, set.
create or replace function public._lb_write(p_board text, p_period text, p_user uuid, p_value numeric, p_detail jsonb, p_mode text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.leaderboard_entries as e (board, period_key, user_id, value, detail, updated_at)
  values (p_board, p_period, p_user, p_value, p_detail, now())
  on conflict (board, period_key, user_id) do update set
    value = case p_mode
      when 'max' then greatest(e.value, excluded.value)
      when 'min' then least(e.value, excluded.value)
      when 'add' then e.value + excluded.value
      else excluded.value end,
    detail = case
      when (p_mode = 'max' and excluded.value > e.value) or (p_mode = 'min' and excluded.value < e.value) or p_mode in ('add', 'set')
        then coalesce(excluded.detail, e.detail)
      else e.detail end,
    updated_at = case
      when (p_mode = 'max' and excluded.value > e.value) or (p_mode = 'min' and excluded.value < e.value)
        or (p_mode = 'add' and excluded.value <> 0) or (p_mode = 'set' and excluded.value <> e.value)
        then now()
      else e.updated_at end;
end;
$$;

create or replace function public._lb_periods(p_board text, p_user uuid, p_value numeric, p_detail jsonb, p_mode text)
returns void language plpgsql security definer set search_path = public as $$
declare
  s public.seasons := public._ensure_season();
begin
  perform public._lb_write(p_board, 'alltime', p_user, p_value, p_detail, p_mode);
  perform public._lb_write(p_board, 'season:' || s.id, p_user, p_value, p_detail, p_mode);
  perform public._lb_write(p_board, 'week:' || public._week_key(), p_user, p_value, p_detail, p_mode);
end;
$$;

-- Tageszähler erhöhen, neuen Wert zurückgeben.
create or replace function public._daily_inc(p_user uuid, p_key text, p_amount numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  dk text := public._day_key();
  v numeric;
begin
  insert into public.player_daily (user_id, day_key, counters) values (p_user, dk, '{}'::jsonb) on conflict do nothing;
  update public.player_daily
    set counters = jsonb_set(counters, array[p_key], to_jsonb(coalesce((counters ->> p_key)::numeric, 0) + p_amount))
    where user_id = p_user and day_key = dk
    returning (counters ->> p_key)::numeric into v;
  return v;
end;
$$;

create or replace function public._record(p_user uuid, p_key text, p_value numeric, p_lower_better boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  old numeric;
begin
  select value into old from public.player_records where user_id = p_user and key = p_key for update;
  if not found then
    insert into public.player_records (user_id, key, value) values (p_user, p_key, p_value);
    return true;
  end if;
  if (p_lower_better and p_value < old) or (not p_lower_better and p_value > old) then
    update public.player_records set value = p_value, achieved_at = now() where user_id = p_user and key = p_key;
    return true;
  end if;
  return false;
end;
$$;

create or replace function public._add_verified_xp(p_user uuid, p_xp bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  total bigint;
  old_level int;
  new_level int;
begin
  select level into old_level from public.player_stats where user_id = p_user for update;
  update public.player_stats set verified_xp = verified_xp + greatest(p_xp, 0), updated_at = now()
    where user_id = p_user returning verified_xp into total;
  new_level := public._level_for_xp(total);
  update public.player_stats set level = new_level where user_id = p_user;
  update public.profiles set verified_xp = total, level = new_level, career_tier = public._tier_for_level(new_level) where id = p_user;
  perform public._lb_write('level', 'alltime', p_user, total, jsonb_build_object('level', new_level), 'set');
  if p_xp > 0 then
    perform public._lb_write('level', 'season:' || (public._ensure_season()).id, p_user, p_xp, jsonb_build_object('level', new_level), 'add');
    perform public._lb_write('level', 'week:' || public._week_key(), p_user, p_xp, jsonb_build_object('level', new_level), 'add');
  end if;
  return jsonb_build_object('level', new_level, 'level_up', new_level > coalesce(old_level, 1));
end;
$$;

create or replace function public._add_skill_xp(p_user uuid, p_skill text, p_xp bigint)
returns void language sql security definer set search_path = public as $$
  update public.player_stats
    set skill_xp = jsonb_set(skill_xp, array[p_skill], to_jsonb(coalesce((skill_xp ->> p_skill)::bigint, 0) + greatest(p_xp, 0)))
    where user_id = p_user;
$$;

create or replace function public._selected_templates(p_period text, p_key text)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from (
    select id from public.challenge_templates
    where period = p_period and active
    order by md5(p_key || ':' || id)
    limit 3
  ) x;
$$;

-- Fortschritt aller passenden Online-Challenges erhöhen. Gibt neu abgeschlossene (und aktuell ausgewählte) IDs zurück.
create or replace function public._challenge_bump(p_user uuid, p_metric text, p_amount numeric, p_distinct text default null)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  t public.challenge_templates;
  pk text;
  cp public.challenge_progress;
  newp int;
  newmeta jsonb;
  done text[] := '{}';
begin
  for t in select * from public.challenge_templates where metric = p_metric and active loop
    pk := case t.period when 'daily' then public._day_key() else public._week_key() end;
    insert into public.challenge_progress (user_id, template_id, period_key) values (p_user, t.id, pk) on conflict do nothing;
    select * into cp from public.challenge_progress where user_id = p_user and template_id = t.id and period_key = pk for update;
    if cp.completed_at is not null then
      continue;
    end if;
    newmeta := cp.meta;
    if p_distinct is not null then
      if not (cp.meta ? p_distinct) then
        newmeta := cp.meta || to_jsonb(p_distinct);
      end if;
      newp := jsonb_array_length(newmeta);
    else
      newp := cp.progress + floor(greatest(p_amount, 0))::int;
    end if;
    update public.challenge_progress
      set progress = newp, meta = newmeta, completed_at = case when newp >= t.target then now() end
      where user_id = p_user and template_id = t.id and period_key = pk;
    if newp >= t.target and t.id = any (public._selected_templates(t.period, pk)) then
      done := done || t.id;
    end if;
  end loop;
  return done;
end;
$$;

-- Saisonpunkte gutschreiben (+ Club-XP/Wochenpunkte, Challenge-Fortschritt, Freundschafts-Challenges).
create or replace function public._add_season_points(p_user uuid, p_points int)
returns void language plpgsql security definer set search_path = public as $$
declare
  s public.seasons;
  wk text := public._week_key();
  cid uuid;
  members int;
  week_total int;
  newxp bigint;
begin
  if p_points is null or p_points <= 0 then
    return;
  end if;
  s := public._ensure_season();
  insert into public.season_scores as sc (season_id, user_id, points, updated_at)
  values (s.id, p_user, p_points, now())
  on conflict (season_id, user_id) do update set points = sc.points + excluded.points, updated_at = now();
  perform public._lb_write('season', 'season:' || s.id, p_user, p_points, null, 'add');
  perform public._lb_write('season', 'week:' || wk, p_user, p_points, null, 'add');
  perform public._lb_write('season', 'alltime', p_user, p_points, null, 'add');
  -- Club
  select club_id into cid from public.club_members where user_id = p_user;
  if cid is not null then
    update public.clubs set xp = xp + p_points where id = cid returning xp into newxp;
    update public.clubs set level = least(50, floor(newxp / 1000.0)::int + 1) where id = cid;
    insert into public.club_member_weekly as w (club_id, user_id, week_key, points)
    values (cid, p_user, wk, p_points)
    on conflict (club_id, user_id, week_key) do update set points = w.points + excluded.points;
    select count(*) into members from public.club_members where club_id = cid;
    select coalesce(sum(points), 0) into week_total from public.club_member_weekly where club_id = cid and week_key = wk;
    if week_total >= 200 * least(members, 10) then
      insert into public.club_weekly (club_id, week_key, completed_at) values (cid, wk, now())
      on conflict (club_id, week_key) do nothing;
    end if;
  end if;
  perform public._challenge_bump(p_user, 'season_points', p_points);
  perform public._friend_challenge_apply(p_user, jsonb_build_object('points', p_points));
end;
$$;

-- Statistischer Wert für Achievement-/Titelregeln.
create or replace function public._stat_value(p_user uuid, p_stat text)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare
  s public.player_stats;
begin
  select * into s from public.player_stats where user_id = p_user;
  return case p_stat
    when 'level' then s.level
    when 'verified_xp' then s.verified_xp
    when 'total_sets' then s.total_sets
    when 'total_reps' then s.total_reps
    when 'perfect_reps' then s.perfect_reps
    when 'laps' then s.laps
    when 'jog_distance' then s.jog_distance
    when 'best_lap_seconds' then s.best_lap_seconds
    when 'best_bench' then s.best_bench
    when 'best_lat' then s.best_lat
    when 'best_curl' then s.best_curl
    when 'best_treadmill_distance' then s.best_treadmill_distance
    when 'shifts' then s.shifts
    when 'meals_cooked' then s.meals_cooked
    when 'challenges_won' then s.challenges_won
    when 'online_challenges' then s.online_challenges
    when 'shared_activities' then s.shared_activities
    when 'events_joined' then s.events_joined
    when 'event_podiums' then s.event_podiums
    when 'clubs_founded' then s.clubs_founded
    when 'friends' then (select count(*) from public.friendships where p_user in (user_a, user_b))
    when 'best_league' then (
      select coalesce(max(public._league_index(public._league_for(sc.points, public._season_rank(sc.season_id, p_user)))), 0)
      from public.season_scores sc where sc.user_id = p_user and sc.points > 0)
    else null
  end;
end;
$$;

create or replace function public._rule_ok(p_user uuid, p_rule jsonb)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v numeric;
  r jsonb;
begin
  if p_rule is null or p_rule ? 'grant' then
    return false;
  end if;
  if p_rule ? 'all' then
    for r in select * from jsonb_array_elements(p_rule -> 'all') loop
      if not public._rule_ok(p_user, r) then
        return false;
      end if;
    end loop;
    return true;
  end if;
  v := public._stat_value(p_user, p_rule ->> 'stat');
  if v is null then
    return false;
  end if;
  if coalesce(p_rule ->> 'op', '>=') = '<=' then
    return v > 0 and v <= (p_rule ->> 'value')::numeric;
  end if;
  return v >= (p_rule ->> 'value')::numeric;
end;
$$;

create or replace function public._grant_title(p_user uuid, p_title text, p_source text)
returns void language sql security definer set search_path = public as $$
  insert into public.player_titles (user_id, title_id, source)
  select p_user, p_title, p_source where exists (select 1 from public.game_titles where id = p_title)
  on conflict do nothing;
$$;

-- Lokale Belohnung (Coins/Unlocks): Titel darin werden serverseitig ebenfalls vergeben.
create or replace function public._grant_reward_titles(p_user uuid, p_reward jsonb, p_source text)
returns void language plpgsql security definer set search_path = public as $$
declare
  u text;
begin
  for u in select jsonb_array_elements_text(coalesce(p_reward -> 'unlocks', '[]'::jsonb)) loop
    if u like 'title:%' then
      perform public._grant_title(p_user, substr(u, 7), p_source);
    end if;
  end loop;
end;
$$;

-- ───────────────────────────── Sessions-API ─────────────────────────────

create or replace function public.start_session(p_kind text, p_params jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  ttl int := public._cfg_num('session_ttl_minutes', 20)::int;
  params jsonb := '{}'::jsonb;
  inp jsonb := case when jsonb_typeof(p_params) = 'object' then p_params else '{}'::jsonb end;
  ex public.game_exercises;
  li int;
  req int;
  skill_lvl int;
  is_verifiable boolean := true;
  why text;
  k text;
  v uuid;
  sess public.game_sessions;
begin
  perform public._rate_limit('start_session', 90, interval '10 minutes');
  if p_kind not in ('training_set', 'jog_lap', 'shift', 'cook') then
    raise exception 'implausible';
  end if;
  update public.game_sessions set status = 'expired', finished_at = now()
    where user_id = uid and status = 'open' and started_at < now() - make_interval(mins => ttl);
  -- Höchstens 6 offene Sessions pro Spieler.
  update public.game_sessions set status = 'expired', finished_at = now()
    where id in (
      select id from public.game_sessions where user_id = uid and status = 'open'
      order by started_at desc offset 5
    );
  if p_kind = 'training_set' then
    select * into ex from public.game_exercises where id = inp ->> 'exercise_id';
    if not found then
      raise exception 'implausible';
    end if;
    begin
      li := (inp ->> 'load_index')::int;
    exception when others then
      raise exception 'implausible';
    end;
    if li is null or li < 0 or li >= jsonb_array_length(ex.loads) then
      raise exception 'implausible';
    end if;
    req := coalesce((ex.loads -> li ->> 'requiredLevel')::int, 1);
    select public._skill_level_for_xp(coalesce((skill_xp ->> ex.skill)::bigint, 0)) into skill_lvl
      from public.player_stats where user_id = uid;
    if req > coalesce(skill_lvl, 1) then
      is_verifiable := false;
      why := 'load_not_verified';
    end if;
    params := jsonb_build_object('exercise_id', ex.id, 'load_index', li);
  elsif p_kind = 'cook' then
    if not exists (select 1 from public.game_recipes where id = inp ->> 'recipe_id') then
      raise exception 'implausible';
    end if;
    params := jsonb_build_object('recipe_id', inp ->> 'recipe_id');
  end if;
  foreach k in array array['activity_id', 'event_instance_id', 'challenge_id'] loop
    if inp ? k and inp ->> k is not null then
      begin
        v := (inp ->> k)::uuid;
        params := params || jsonb_build_object(k, v);
      exception when others then
        raise exception 'implausible';
      end;
    end if;
  end loop;
  insert into public.game_sessions (user_id, kind, params, verifiable, verify_reason)
  values (uid, p_kind, params, is_verifiable, why)
  returning * into sess;
  return jsonb_build_object('session_id', sess.id, 'started_at', sess.started_at, 'verifiable', sess.verifiable, 'reason', sess.verify_reason);
end;
$$;

create or replace function public._num(p_obj jsonb, p_key text)
returns numeric language plpgsql immutable as $$
begin
  if p_obj is null or not (p_obj ? p_key) or jsonb_typeof(p_obj -> p_key) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_obj -> p_key) <> 'number' then
    raise exception 'implausible';
  end if;
  return (p_obj ->> p_key)::numeric;
end;
$$;

create or replace function public.submit_session(p_session uuid, p_result jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  ttl int := public._cfg_num('session_ttl_minutes', 20)::int;
  min_lap numeric := public._cfg_num('min_lap_seconds', 12);
  s public.game_sessions;
  r jsonb := case when jsonb_typeof(p_result) = 'object' then p_result else '{}'::jsonb end;
  elapsed numeric;
  reject text;
  ex public.game_exercises;
  li int;
  reps numeric := 0;
  perfect numeric := 0;
  misses numeric := 0;
  distance numeric := 0;
  zone numeric := 0;
  secs numeric;
  correct numeric;
  total numeric;
  n numeric;
  total_today numeric;
  dim numeric;
  skill_lvl int;
  allowed_li int := 0;
  eff_li int;
  xp bigint := 0;
  sxp bigint := 0;
  successful boolean := false;
  is_verified boolean;
  load_value numeric;
  one_rm numeric;
  score numeric;
  pts int := 0;
  lvl jsonb;
  records jsonb := '[]'::jsonb;
  done text[] := '{}';
  ev jsonb;
  act jsonb;
  comm jsonb := '[]'::jsonb;
  v_summary jsonb;
  cur_level int;
  why text;
  i int;
begin
  perform public._rate_limit('submit_session', 120, interval '10 minutes');
  select * into s from public.game_sessions where id = p_session and user_id = uid for update;
  if not found or s.status <> 'open' then
    raise exception 'session_invalid';
  end if;
  if s.started_at < now() - make_interval(mins => ttl) then
    update public.game_sessions set status = 'expired', finished_at = now() where id = s.id;
    raise exception 'session_invalid';
  end if;
  elapsed := extract(epoch from (now() - s.started_at));
  is_verified := s.verifiable;

  -- ── Plausibilität ──
  begin
    if s.kind = 'training_set' then
      select * into ex from public.game_exercises where id = s.params ->> 'exercise_id';
      li := (s.params ->> 'load_index')::int;
      reps := coalesce(public._num(r, 'reps'), 0);
      perfect := coalesce(public._num(r, 'perfect'), 0);
      misses := coalesce(public._num(r, 'misses'), 0);
      if reps < 0 or reps > ex.reps_per_set or reps <> floor(reps) or perfect < 0 or perfect > reps or perfect <> floor(perfect) or misses < 0 then
        reject := 'implausible';
      elsif ex.minigame = 'endurance' then
        distance := coalesce(public._num(r, 'distance'), 0);
        zone := coalesce(public._num(r, 'zone_ratio'), 0);
        if distance < 0 or distance > 4200 or zone < 0 or zone > 1 then
          reject := 'implausible';
        elsif elapsed < 28 then
          reject := 'too_fast';
        end if;
      elsif elapsed < 4 + reps * 0.4 then
        reject := 'too_fast';
      end if;
    elsif s.kind = 'jog_lap' then
      secs := public._num(r, 'seconds');
      if secs is null or secs > 600 then
        reject := 'implausible';
      elsif secs < min_lap then
        reject := 'too_fast';
      elsif elapsed < secs - 2 then
        reject := 'too_fast';
      end if;
    elsif s.kind = 'shift' then
      correct := public._num(r, 'correct');
      total := public._num(r, 'total');
      if correct is null or total is null or total < 1 or total > 30 or correct < 0 or correct > total or correct <> floor(correct) then
        reject := 'implausible';
      elsif elapsed < total * 0.9 then
        reject := 'too_fast';
      end if;
    elsif s.kind = 'cook' then
      if elapsed < 1 then
        reject := 'too_fast';
      end if;
    end if;
  exception when others then
    reject := 'implausible';
  end;

  select level into cur_level from public.player_stats where user_id = uid;
  if reject is not null then
    v_summary := jsonb_build_object(
      'accepted', false, 'verified', false, 'reason', reject, 'xp', 0, 'level', coalesce(cur_level, 1), 'level_up', false,
      'season_points', 0, 'new_records', '[]'::jsonb, 'challenges_completed', '[]'::jsonb, 'event', null, 'activity', null, 'community', '[]'::jsonb);
    update public.game_sessions set status = 'rejected', finished_at = now(), result = r, summary = v_summary where id = s.id;
    return v_summary;
  end if;

  -- ── Wirkungen ──
  if s.kind = 'training_set' then
    n := public._daily_inc(uid, 'sets:' || ex.id, 1);
    total_today := public._daily_inc(uid, 'sets_total', 1);
    dim := case when n <= 4 then 1 when n <= 8 then 0.5 else 0.1 end;
    select public._skill_level_for_xp(coalesce((skill_xp ->> ex.skill)::bigint, 0)) into skill_lvl from public.player_stats where user_id = uid;
    for i in 0 .. jsonb_array_length(ex.loads) - 1 loop
      if coalesce((ex.loads -> i ->> 'requiredLevel')::int, 1) <= coalesce(skill_lvl, 1) then
        allowed_li := i;
      end if;
    end loop;
    eff_li := case when is_verified then li else least(li, allowed_li) end;
    xp := round((reps + 0.5 * perfect) * ex.xp_per_rep * (1 + 0.15 * eff_li) * dim);
    sxp := round((reps + 0.5 * perfect) * ex.skill_xp_per_rep * (1 + 0.15 * eff_li) * dim);
    successful := reps >= ceil(ex.reps_per_set * 0.6);
    load_value := (ex.loads -> li ->> 'value')::numeric;
    update public.player_stats
      set total_sets = total_sets + 1,
          successful_sets = successful_sets + (case when successful then 1 else 0 end),
          total_reps = total_reps + reps::int,
          perfect_reps = perfect_reps + perfect::int,
          updated_at = now()
      where user_id = uid;
    perform public._add_skill_xp(uid, ex.skill, sxp);
    lvl := public._add_verified_xp(uid, xp);
    if is_verified and successful then
      if ex.id = 'bench_press' then
        one_rm := round(load_value * (1 + reps / 30.0), 1);
        update public.player_stats set best_bench = greatest(coalesce(best_bench, 0), load_value) where user_id = uid;
        if public._record(uid, 'bench_load', load_value, false) then
          records := records || jsonb_build_object('key', 'bench_load', 'value', load_value);
        end if;
        if public._record(uid, 'bench_1rm', one_rm, false) then
          records := records || jsonb_build_object('key', 'bench_1rm', 'value', one_rm);
        end if;
        perform public._lb_periods('strength', uid, one_rm, jsonb_build_object('load', load_value, 'reps', reps), 'max');
      elsif ex.id = 'lat_pulldown' then
        update public.player_stats set best_lat = greatest(coalesce(best_lat, 0), load_value) where user_id = uid;
        if public._record(uid, 'lat_load', load_value, false) then
          records := records || jsonb_build_object('key', 'lat_load', 'value', load_value);
        end if;
      elsif ex.id = 'bicep_curls' then
        update public.player_stats set best_curl = greatest(coalesce(best_curl, 0), load_value) where user_id = uid;
        if public._record(uid, 'curl_load', load_value, false) then
          records := records || jsonb_build_object('key', 'curl_load', 'value', load_value);
        end if;
      end if;
      if ex.minigame = 'endurance' and distance > 0 then
        update public.player_stats set best_treadmill_distance = greatest(coalesce(best_treadmill_distance, 0), distance) where user_id = uid;
        if public._record(uid, 'treadmill_distance', distance, false) then
          records := records || jsonb_build_object('key', 'treadmill_distance', 'value', distance);
        end if;
        perform public._lb_periods('endurance', uid, distance, jsonb_build_object('speed', load_value), 'max');
      end if;
    end if;
    if is_verified then
      score := reps * 100 + perfect * 50 + li * 40;
      update public.player_stats set best_minigame_score = greatest(coalesce(best_minigame_score, 0), score) where user_id = uid;
      if public._record(uid, 'minigame_score', score, false) then
        records := records || jsonb_build_object('key', 'minigame_score', 'value', score);
      end if;
      perform public._lb_periods('minigame', uid, score, jsonb_build_object('exercise_id', ex.id), 'max');
    end if;
    pts := case when successful then (case when total_today > 12 then 3 else 10 + (case when n = 1 then 5 else 0 end) end) else 2 end;
    perform public._add_season_points(uid, pts);
    if successful then
      done := done || public._challenge_bump(uid, 'sets_success', 1);
    end if;
    if perfect > 0 then
      done := done || public._challenge_bump(uid, 'perfect_reps', perfect);
    end if;
    done := done || public._challenge_bump(uid, 'distinct_exercises', 1, ex.id);
    done := done || public._challenge_bump(uid, 'distinct_kinds', 1, 'training');
    if distance > 0 then
      done := done || public._challenge_bump(uid, 'distance_m', distance);
    end if;
    ev := public._event_apply(uid, s.params, 'training_set',
      jsonb_build_object('exercise_id', ex.id, 'verified', is_verified, 'successful', successful, 'one_rm', one_rm, 'distance', distance));
    act := public._activity_apply(uid, s.params, 'training_set', jsonb_build_object('successful', successful, 'reps', reps));
    perform public._friend_challenge_apply(uid, jsonb_build_object('reps', case when successful then reps else 0 end, 'score', score));
    if successful then
      comm := comm || public._community_apply(uid, 'sets', 1);
    end if;
    if distance > 0 then
      comm := comm || public._community_apply(uid, 'distance_m', distance);
    end if;

  elsif s.kind = 'jog_lap' then
    n := public._daily_inc(uid, 'laps', 1);
    dim := case when n <= 8 then 1 else 0.25 end;
    xp := round(14 * dim);
    sxp := round(16 * dim);
    successful := true;
    update public.player_stats
      set laps = laps + 1, jog_distance = jog_distance + 400,
          best_lap_seconds = least(coalesce(best_lap_seconds, secs), secs), updated_at = now()
      where user_id = uid;
    perform public._add_skill_xp(uid, 'endurance', sxp);
    lvl := public._add_verified_xp(uid, xp);
    if public._record(uid, 'lap_seconds', secs, true) then
      records := records || jsonb_build_object('key', 'lap_seconds', 'value', secs);
    end if;
    perform public._lb_periods('fastest_lap', uid, secs, null, 'min');
    pts := case when n <= 10 then 6 else 1 end;
    perform public._add_season_points(uid, pts);
    done := done || public._challenge_bump(uid, 'laps', 1);
    done := done || public._challenge_bump(uid, 'distance_m', 400);
    done := done || public._challenge_bump(uid, 'distinct_kinds', 1, 'jog');
    ev := public._event_apply(uid, s.params, 'jog_lap', jsonb_build_object('seconds', secs, 'distance', 400));
    act := public._activity_apply(uid, s.params, 'jog_lap', jsonb_build_object('seconds', secs));
    perform public._friend_challenge_apply(uid, jsonb_build_object('lap_seconds', secs));
    comm := comm || public._community_apply(uid, 'distance_m', 400);

  elsif s.kind = 'shift' then
    n := public._daily_inc(uid, 'shifts', 1);
    if n > 4 then
      why := 'daily_limit';
    else
      xp := 30;
      update public.player_stats set shifts = shifts + 1, updated_at = now() where user_id = uid;
      lvl := public._add_verified_xp(uid, xp);
      pts := case when n <= 2 then 5 else 0 end;
      perform public._add_season_points(uid, pts);
      done := done || public._challenge_bump(uid, 'shift', 1);
      done := done || public._challenge_bump(uid, 'distinct_kinds', 1, 'shift');
    end if;

  elsif s.kind = 'cook' then
    n := public._daily_inc(uid, 'cooks', 1);
    if n > 10 then
      why := 'daily_limit';
    else
      select coalesce(g.xp, 10) into xp from public.game_recipes g where g.id = s.params ->> 'recipe_id';
      update public.player_stats set meals_cooked = meals_cooked + 1, updated_at = now() where user_id = uid;
      lvl := public._add_verified_xp(uid, xp);
      pts := case when n <= 5 then 3 else 0 end;
      perform public._add_season_points(uid, pts);
      done := done || public._challenge_bump(uid, 'cook', 1);
      done := done || public._challenge_bump(uid, 'distinct_kinds', 1, 'cook');
      comm := comm || public._community_apply(uid, 'meals', 1);
    end if;
  end if;

  if why is null then
    comm := comm || public._community_apply(uid, 'activities', 1);
  end if;
  select level into cur_level from public.player_stats where user_id = uid;
  v_summary := jsonb_build_object(
    'accepted', true,
    'verified', is_verified,
    'reason', coalesce(why, case when not is_verified then s.verify_reason end),
    'xp', xp,
    'level', coalesce((lvl ->> 'level')::int, cur_level, 1),
    'level_up', coalesce((lvl ->> 'level_up')::boolean, false),
    'season_points', pts,
    'new_records', records,
    'challenges_completed', to_jsonb(coalesce(done, '{}')),
    'event', ev,
    'activity', act,
    'community', comm
  );
  update public.game_sessions set status = 'completed', finished_at = now(), result = r, summary = v_summary where id = s.id;
  return v_summary;
end;
$$;

-- ───────────────────────────── Ranglisten-API ─────────────────────────────

create or replace function public.get_leaderboard(
  p_board text,
  p_period text default 'alltime',
  p_scope text default 'global',
  p_offset int default 0,
  p_limit int default 50,
  p_search text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  viewer uuid := public._me();
  s public.seasons := public._ensure_season();
  pk text;
  is_asc boolean := p_board = 'fastest_lap';
  lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
  off int := greatest(coalesce(p_offset, 0), 0);
  q text := nullif(lower(trim(coalesce(p_search, ''))), '');
  res jsonb;
begin
  perform public._rate_limit('leaderboard', 60, interval '1 minute');
  if p_board not in ('level', 'strength', 'endurance', 'fastest_lap', 'minigame', 'challenges', 'achievements', 'season')
    or p_scope not in ('global', 'friends') or p_period not in ('alltime', 'season', 'week') then
    raise exception 'implausible';
  end if;
  pk := case p_period
    when 'season' then 'season:' || s.id
    when 'week' then 'week:' || public._week_key()
    else case when p_board = 'season' then 'season:' || s.id else 'alltime' end
  end;
  with base as (
    select e.user_id, e.value, e.detail, e.updated_at, p.username, p.display_name
    from public.leaderboard_entries e
    join public.profiles p on p.id = e.user_id
    where e.board = p_board and e.period_key = pk and not p.is_banned
      and (e.user_id = viewer or coalesce((p.privacy ->> 'show_on_leaderboards')::boolean, true) or public._are_friends(viewer, e.user_id))
      and not public._is_blocked_either(viewer, e.user_id)
      and (p_scope = 'global' or e.user_id = viewer or public._are_friends(viewer, e.user_id))
  ), ranked as (
    select b.*, (rank() over (
      order by case when is_asc then b.value end asc nulls last,
               case when not is_asc then b.value end desc nulls last,
               b.updated_at asc
    ))::int as rnk
    from base b
  ), filtered as (
    select * from ranked r
    where q is null or lower(r.username) like replace(replace(q, '%', '\%'), '_', '\_') || '%' escape '\' or lower(r.display_name) like '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%' escape '\'
  )
  select jsonb_build_object(
    'board', p_board,
    'period', p_period,
    'scope', p_scope,
    'period_key', pk,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('rank', f.rnk, 'player', public._player_summary(viewer, f.user_id), 'value', f.value, 'detail', f.detail, 'updated_at', f.updated_at) order by f.rnk, f.updated_at)
      from (select * from filtered order by rnk, updated_at offset off limit lim) f
    ), '[]'::jsonb),
    'total', (select count(*) from filtered),
    'me', (
      select jsonb_build_object('rank', r.rnk, 'player', public._player_summary(viewer, r.user_id), 'value', r.value, 'detail', r.detail, 'updated_at', r.updated_at)
      from ranked r where r.user_id = viewer
    ),
    'updated_at', (select max(updated_at) from base)
  ) into res;
  return res;
end;
$$;

-- ───────────────────────────── Saison-API ─────────────────────────────

create or replace function public.get_season()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  s public.seasons := public._ensure_season();
  pts int;
  rnk int;
  lg text;
  nxt text;
  nxt_pts int;
begin
  select points into pts from public.season_scores where season_id = s.id and user_id = uid;
  pts := coalesce(pts, 0);
  rnk := public._season_rank(s.id, uid);
  lg := public._league_for(pts, rnk);
  nxt := case lg when 'bronze' then 'silver' when 'silver' then 'gold' when 'gold' then 'platinum'
    when 'platinum' then 'diamond' when 'diamond' then 'master' when 'master' then 'champion' else null end;
  nxt_pts := case nxt when 'silver' then 300 when 'gold' then 800 when 'platinum' then 1600 when 'diamond' then 2800
    when 'master' then 4500 else null end;
  return jsonb_build_object(
    'season', jsonb_build_object('id', s.id, 'name', s.name, 'starts_at', s.starts_at, 'ends_at', s.ends_at),
    'me', jsonb_build_object('points', pts, 'league', lg, 'rank', rnk, 'next_league', nxt, 'next_league_points', nxt_pts),
    'leagues', jsonb_build_array(
      jsonb_build_object('id', 'bronze', 'min_points', 0, 'top_percent', null),
      jsonb_build_object('id', 'silver', 'min_points', 300, 'top_percent', null),
      jsonb_build_object('id', 'gold', 'min_points', 800, 'top_percent', null),
      jsonb_build_object('id', 'platinum', 'min_points', 1600, 'top_percent', null),
      jsonb_build_object('id', 'diamond', 'min_points', 2800, 'top_percent', null),
      jsonb_build_object('id', 'master', 'min_points', 4500, 'top_percent', null),
      jsonb_build_object('id', 'champion', 'min_points', 4500, 'top_percent', null)
    ),
    'history', public._season_history(uid),
    'unclaimed_rewards', (
      select count(*) from public.season_scores sc join public.seasons se on se.id = sc.season_id
      where sc.user_id = uid and sc.points > 0 and se.ends_at <= now()
        and not exists (select 1 from public.reward_transactions t where t.user_id = uid and t.source = 'season' and t.source_key = se.id::text)
    )
  );
end;
$$;

create or replace function public._season_reward(p_league text)
returns jsonb language sql immutable as $$
  select case p_league
    when 'bronze' then '{"coins":50,"unlocks":[]}'::jsonb
    when 'silver' then '{"coins":100,"unlocks":["frame:season_silver"]}'::jsonb
    when 'gold' then '{"coins":200,"unlocks":["frame:season_gold"]}'::jsonb
    when 'platinum' then '{"coins":300,"unlocks":["frame:season_platinum"]}'::jsonb
    when 'diamond' then '{"coins":400,"unlocks":["frame:season_diamond"]}'::jsonb
    when 'master' then '{"coins":600,"unlocks":["title:season_champion","trophy:season"]}'::jsonb
    when 'champion' then '{"coins":1000,"unlocks":["title:season_champion","trophy:season","frame:season_champion"]}'::jsonb
    else '{"coins":0,"unlocks":[]}'::jsonb
  end;
$$;

create or replace function public.claim_season_rewards()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  rec record;
  lg text;
  reward jsonb;
  claimed jsonb := '[]'::jsonb;
begin
  perform public._rate_limit('claim_season', 20, interval '1 minute');
  for rec in
    select sc.season_id, sc.points from public.season_scores sc join public.seasons se on se.id = sc.season_id
    where sc.user_id = uid and sc.points > 0 and se.ends_at <= now()
    order by sc.season_id
  loop
    lg := public._league_for(rec.points, public._season_rank(rec.season_id, uid));
    reward := public._season_reward(lg);
    if public._try_reward(uid, 'season', rec.season_id::text, reward || jsonb_build_object('league', lg)) then
      perform public._grant_reward_titles(uid, reward, 'season');
      perform public._notify(uid, 'season_reward', jsonb_build_object('season_id', rec.season_id, 'league', lg, 'text', 'Saisonbelohnung erhalten!'));
      claimed := claimed || jsonb_build_object('season_id', rec.season_id, 'league', lg, 'reward', reward);
    end if;
  end loop;
  return jsonb_build_object('claimed', claimed);
end;
$$;

-- ───────────────────────────── Online-Challenges-API ─────────────────────────────

create or replace function public._challenge_json(p_user uuid, t public.challenge_templates, p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'template_id', t.id,
    'period', t.period,
    'period_key', p_key,
    'title', t.title,
    'description', t.description,
    'metric', t.metric,
    'target', t.target,
    'progress', least(coalesce(cp.progress, 0), t.target),
    'completed', coalesce(cp.completed_at is not null, false),
    'claimed', coalesce(cp.claimed_at is not null, false),
    'reward', t.reward
  )
  from (select 1) one
  left join public.challenge_progress cp on cp.user_id = p_user and cp.template_id = t.id and cp.period_key = p_key;
$$;

create or replace function public.get_online_challenges()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  dk text := public._day_key();
  wk text := public._week_key();
  today date := (now() at time zone 'utc')::date;
begin
  return jsonb_build_object(
    'daily', coalesce((
      select jsonb_agg(public._challenge_json(uid, t, dk) order by t.id)
      from public.challenge_templates t where t.id = any (public._selected_templates('daily', dk))
    ), '[]'::jsonb),
    'weekly', coalesce((
      select jsonb_agg(public._challenge_json(uid, t, wk) order by t.id)
      from public.challenge_templates t where t.id = any (public._selected_templates('weekly', wk))
    ), '[]'::jsonb),
    'daily_resets_at', ((today + 1)::timestamp at time zone 'utc'),
    'weekly_resets_at', ((date_trunc('week', today::timestamp) + interval '7 days') at time zone 'utc')
  );
end;
$$;

create or replace function public.claim_online_challenge(p_template text, p_period text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  t public.challenge_templates;
  cur_key text;
  cp public.challenge_progress;
  xp bigint;
  pts int;
begin
  perform public._rate_limit('claim_challenge', 30, interval '1 minute');
  select * into t from public.challenge_templates where id = p_template;
  if not found then
    raise exception 'not_found';
  end if;
  cur_key := case t.period when 'daily' then public._day_key() else public._week_key() end;
  if p_period is distinct from cur_key or not (t.id = any (public._selected_templates(t.period, cur_key))) then
    raise exception 'not_eligible';
  end if;
  select * into cp from public.challenge_progress where user_id = uid and template_id = t.id and period_key = cur_key for update;
  if not found or cp.completed_at is null then
    raise exception 'not_finished';
  end if;
  if cp.claimed_at is not null then
    raise exception 'already_claimed';
  end if;
  if not public._try_reward(uid, 'challenge', t.id || ':' || cur_key, t.reward) then
    raise exception 'already_claimed';
  end if;
  update public.challenge_progress set claimed_at = now() where user_id = uid and template_id = t.id and period_key = cur_key;
  xp := coalesce((t.reward ->> 'xp')::bigint, 0);
  pts := coalesce((t.reward ->> 'season_points')::int, 0);
  perform public._add_verified_xp(uid, xp);
  perform public._add_season_points(uid, pts);
  update public.player_stats set online_challenges = online_challenges + 1, challenges_completed = challenges_completed + 1 where user_id = uid;
  perform public._lb_periods('challenges', uid, 1, null, 'add');
  perform public._grant_reward_titles(uid, t.reward -> 'local', 'challenge');
  return jsonb_build_object('reward', coalesce(t.reward -> 'local', '{"coins":0,"unlocks":[]}'::jsonb), 'xp', xp, 'season_points', pts);
end;
$$;

-- ───────────────────────────── Achievements & Titel ─────────────────────────────

create or replace function public.sync_achievements(p_ids text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  a public.achievements_server;
  recorded text[] := '{}';
  before_count int;
  after_count int;
begin
  perform public._rate_limit('sync_achievements', 20, interval '1 minute');
  select count(*) into before_count from public.player_achievements where user_id = uid and verified;
  for a in select * from public.achievements_server where id = any (coalesce(p_ids[1:100], '{}')) loop
    if a.verifiable then
      if public._rule_ok(uid, a.rule) then
        insert into public.player_achievements (user_id, achievement_id, verified) values (uid, a.id, true)
        on conflict (user_id, achievement_id) do update set verified = true;
      end if;
    else
      insert into public.player_achievements (user_id, achievement_id, verified) values (uid, a.id, false)
      on conflict do nothing;
      if found then
        recorded := recorded || a.id;
      end if;
    end if;
  end loop;
  select count(*) into after_count from public.player_achievements where user_id = uid and verified;
  update public.player_stats set achievements_verified = after_count where user_id = uid;
  perform public._lb_write('achievements', 'alltime', uid, after_count, null, 'set');
  if after_count > before_count then
    perform public._lb_write('achievements', 'season:' || (public._ensure_season()).id, uid, after_count - before_count, null, 'add');
    perform public._lb_write('achievements', 'week:' || public._week_key(), uid, after_count - before_count, null, 'add');
  end if;
  return jsonb_build_object(
    'verified', coalesce((select jsonb_agg(achievement_id order by achievement_id) from public.player_achievements where user_id = uid and verified), '[]'::jsonb),
    'recorded', to_jsonb(recorded)
  );
end;
$$;

create or replace function public.sync_titles(p_titles text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  t public.game_titles;
begin
  perform public._rate_limit('sync_titles', 20, interval '1 minute');
  for t in select * from public.game_titles where id = any (coalesce(p_titles[1:100], '{}')) loop
    if not t.verifiable or public._rule_ok(uid, t.rule) then
      perform public._grant_title(uid, t.id, 'sync');
    end if;
  end loop;
  return jsonb_build_object('granted', coalesce((
    select jsonb_agg(title_id order by title_id) from public.player_titles
    where user_id = uid and title_id = any (coalesce(p_titles, '{}'))
  ), '[]'::jsonb));
end;
$$;

create or replace function public.get_online_counters()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  st public.player_stats;
begin
  select * into st from public.player_stats where user_id = uid;
  return jsonb_build_object(
    'friends', (select count(*) from public.friendships where uid in (user_a, user_b)),
    'sharedActivities', coalesce(st.shared_activities, 0),
    'clubFounded', coalesce(st.clubs_founded, 0),
    'clubMember', case when exists (select 1 from public.club_members where user_id = uid) then 1 else 0 end,
    'bestLeague', coalesce(public._stat_value(uid, 'best_league'), 0),
    'eventsJoined', coalesce(st.events_joined, 0),
    'eventPodiums', coalesce(st.event_podiums, 0),
    'challengesWon', coalesce(st.challenges_won, 0),
    'onlineChallenges', coalesce(st.online_challenges, 0)
  );
end;
$$;
