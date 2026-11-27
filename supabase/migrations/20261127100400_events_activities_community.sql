-- FitTown 2.0 – Events (datengetrieben), gemeinsame Aktivitäten, Freundschafts-Challenges und Community-Ziele.

-- ───────────────────────────── Tabellen ─────────────────────────────

create table public.event_definitions (
  id text primary key,
  name text not null,
  description text not null,
  kind text not null check (kind in ('race', 'strength', 'cooking', 'team', 'festival')),
  metric text not null check (metric in ('fastest_lap', 'strength_score', 'distance', 'points')),
  location jsonb not null,
  rules jsonb not null default '[]'::jsonb,
  -- {"weekday": 0-6 (0 = Sonntag, UTC), "start_hour": 0-23, "duration_hours": n}
  schedule jsonb not null,
  rewards jsonb not null,
  active boolean not null default true
);
alter table public.event_definitions enable row level security;

create table public.event_instances (
  id uuid primary key default gen_random_uuid(),
  definition_id text not null references public.event_definitions (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unique (definition_id, starts_at),
  check (ends_at > starts_at)
);
create index event_instances_time_idx on public.event_instances (starts_at, ends_at);
alter table public.event_instances enable row level security;

create table public.event_participants (
  instance_id uuid not null references public.event_instances (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  best_score numeric,
  attempts int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (instance_id, user_id)
);
create index event_participants_user_idx on public.event_participants (user_id);
alter table public.event_participants enable row level security;

create table public.shared_activities (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('training', 'jogging', 'race')),
  host_id uuid not null references auth.users (id) on delete cascade,
  room_id uuid references public.game_rooms (id) on delete set null,
  status text not null default 'lobby' check (status in ('lobby', 'running', 'finished', 'cancelled')),
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ends_at timestamptz,
  finished_at timestamptz
);
create index shared_activities_host_idx on public.shared_activities (host_id, status);
alter table public.shared_activities enable row level security;

create table public.activity_participants (
  activity_id uuid not null references public.shared_activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  sets int not null default 0,
  successful_sets int not null default 0,
  reps int not null default 0,
  laps int not null default 0,
  best_lap numeric,
  distance numeric not null default 0,
  valid_results int not null default 0,
  completed boolean not null default false,
  primary key (activity_id, user_id)
);
create index activity_participants_user_idx on public.activity_participants (user_id);
alter table public.activity_participants enable row level security;

create table public.friend_challenges (
  id uuid primary key default gen_random_uuid(),
  metric text not null check (metric in ('reps', 'lap_time', 'minigame_score', 'weekly_points')),
  creator_id uuid not null references auth.users (id) on delete cascade,
  opponent_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'finished', 'declined', 'cancelled')),
  hours int not null check (hours between 1 and 168),
  created_at timestamptz not null default now(),
  starts_at timestamptz,
  ends_at timestamptz,
  creator_score numeric,
  opponent_score numeric,
  winner_id uuid references auth.users (id) on delete set null,
  finalized_at timestamptz,
  check (creator_id <> opponent_id)
);
create index friend_challenges_creator_idx on public.friend_challenges (creator_id, status);
create index friend_challenges_opponent_idx on public.friend_challenges (opponent_id, status);
alter table public.friend_challenges enable row level security;

create table public.community_goals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  metric text not null check (metric in ('distance_m', 'sets', 'activities', 'meals')),
  target numeric not null check (target > 0),
  progress numeric not null default 0,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  completed_at timestamptz,
  reward jsonb not null default '{"coins":0,"unlocks":[]}'::jsonb,
  unlock_key text
);
alter table public.community_goals enable row level security;

create table public.community_contributions (
  goal_id uuid not null references public.community_goals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric not null default 0,
  primary key (goal_id, user_id)
);
alter table public.community_contributions enable row level security;

-- ───────────────────────────── Events ─────────────────────────────

create or replace function public._ensure_event_instances(p_days int)
returns void language plpgsql security definer set search_path = public as $$
declare
  d public.event_definitions;
  day date;
  st timestamptz;
begin
  for d in select * from public.event_definitions where active loop
    for day in
      select g::date from generate_series(
        (now() at time zone 'utc')::date - 7,
        (now() at time zone 'utc')::date + greatest(coalesce(p_days, 14), 1),
        interval '1 day') g
    loop
      if extract(dow from day)::int = (d.schedule ->> 'weekday')::int then
        st := (day::timestamp + make_interval(hours => (d.schedule ->> 'start_hour')::int)) at time zone 'utc';
        insert into public.event_instances (definition_id, starts_at, ends_at)
        values (d.id, st, st + make_interval(hours => (d.schedule ->> 'duration_hours')::int))
        on conflict (definition_id, starts_at) do nothing;
      end if;
    end loop;
  end loop;
end;
$$;

create or replace function public._event_asc(p_metric text)
returns boolean language sql immutable as $$
  select p_metric = 'fastest_lap';
$$;

create or replace function public._event_rank(p_instance uuid, p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when me.best_score is null then null else (
    select count(*)::int + 1 from public.event_participants o
    where o.instance_id = p_instance and o.best_score is not null
      and (case when public._event_asc(d.metric) then o.best_score < me.best_score else o.best_score > me.best_score end
           or (o.best_score = me.best_score and o.updated_at < me.updated_at))
  ) end
  from public.event_participants me
  join public.event_instances i on i.id = me.instance_id
  join public.event_definitions d on d.id = i.definition_id
  where me.instance_id = p_instance and me.user_id = p_user;
$$;

create or replace function public._event_json(p_user uuid, p_instance uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', i.id,
    'definition_id', d.id,
    'name', d.name,
    'description', d.description,
    'kind', d.kind,
    'metric', d.metric,
    'location', d.location,
    'rules', d.rules,
    'starts_at', i.starts_at,
    'ends_at', i.ends_at,
    'status', case when now() < i.starts_at then 'upcoming' when now() < i.ends_at then 'active' else 'finished' end,
    'participants', (select count(*) from public.event_participants p where p.instance_id = i.id),
    'joined', ep.user_id is not null,
    'my_best', ep.best_score,
    'my_rank', public._event_rank(i.id, p_user),
    'reward_claimed', exists (select 1 from public.reward_transactions t where t.user_id = p_user and t.source = 'event' and t.source_key = i.id::text),
    'rewards', d.rewards
  )
  from public.event_instances i
  join public.event_definitions d on d.id = i.definition_id
  left join public.event_participants ep on ep.instance_id = i.id and ep.user_id = p_user
  where i.id = p_instance;
$$;

create or replace function public.get_events(p_days int default 14)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  days int := least(greatest(coalesce(p_days, 14), 1), 60);
begin
  perform public._ensure_event_instances(days);
  return coalesce((
    select jsonb_agg(public._event_json(uid, i.id) order by i.starts_at)
    from public.event_instances i join public.event_definitions d on d.id = i.definition_id
    where d.active and i.ends_at >= now() - interval '7 days' and i.starts_at <= now() + make_interval(days => days)
  ), '[]'::jsonb);
end;
$$;

create or replace function public.join_event(p_instance uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  i public.event_instances;
begin
  perform public._rate_limit('join_event', 20, interval '1 minute');
  select * into i from public.event_instances where id = p_instance;
  if not found or i.ends_at <= now() then
    raise exception 'event_not_active';
  end if;
  insert into public.event_participants (instance_id, user_id) values (i.id, uid) on conflict do nothing;
  if found then
    update public.player_stats set events_joined = events_joined + 1 where user_id = uid;
    perform public._challenge_bump(uid, 'event_join', 1);
  end if;
end;
$$;

-- Wendet ein akzeptiertes Ergebnis auf laufende Events an, für die der Spieler angemeldet ist.
create or replace function public._event_apply(p_user uuid, p_params jsonb, p_kind text, p_vals jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  rec record;
  newbest numeric;
  res jsonb;
begin
  for rec in
    select i.id, d.metric, ep.best_score
    from public.event_participants ep
    join public.event_instances i on i.id = ep.instance_id
    join public.event_definitions d on d.id = i.definition_id
    where ep.user_id = p_user and now() between i.starts_at and i.ends_at
      and (p_params ->> 'event_instance_id' is null or i.id::text = p_params ->> 'event_instance_id')
    for update of ep
  loop
    newbest := null;
    if rec.metric = 'distance' and p_kind = 'jog_lap' then
      newbest := coalesce(rec.best_score, 0) + coalesce((p_vals ->> 'distance')::numeric, 0);
    elsif rec.metric = 'fastest_lap' and p_kind = 'jog_lap' then
      newbest := least(coalesce(rec.best_score, (p_vals ->> 'seconds')::numeric), (p_vals ->> 'seconds')::numeric);
    elsif rec.metric = 'strength_score' and p_kind = 'training_set' and p_vals ->> 'exercise_id' = 'bench_press'
      and (p_vals ->> 'verified')::boolean and (p_vals ->> 'successful')::boolean and p_vals ->> 'one_rm' is not null then
      newbest := greatest(coalesce(rec.best_score, 0), (p_vals ->> 'one_rm')::numeric);
    else
      continue;
    end if;
    update public.event_participants
      set best_score = newbest, attempts = attempts + 1,
          updated_at = case when newbest is distinct from rec.best_score then now() else updated_at end
      where instance_id = rec.id and user_id = p_user;
    if res is null then
      res := jsonb_build_object('instance_id', rec.id, 'best', newbest, 'improved', newbest is distinct from rec.best_score);
    end if;
  end loop;
  return res;
end;
$$;

create or replace function public.get_event_results(p_instance uuid, p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  metric text;
  lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  select d.metric into metric from public.event_instances i join public.event_definitions d on d.id = i.definition_id where i.id = p_instance;
  if metric is null then
    raise exception 'not_found';
  end if;
  return jsonb_build_object(
    'instance_id', p_instance,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('rank', x.rnk, 'player', public._player_summary(uid, x.user_id), 'score', x.best_score) order by x.rnk)
      from (
        select ep.user_id, ep.best_score, (rank() over (
          order by case when public._event_asc(metric) then ep.best_score end asc,
                   case when not public._event_asc(metric) then ep.best_score end desc,
                   ep.updated_at asc))::int as rnk
        from public.event_participants ep
        join public.profiles p on p.id = ep.user_id
        where ep.instance_id = p_instance and ep.best_score is not null and not p.is_banned
          and not public._is_blocked_either(uid, ep.user_id)
        order by rnk limit lim
      ) x
    ), '[]'::jsonb),
    'me', (
      select jsonb_build_object('rank', public._event_rank(p_instance, uid), 'score', ep.best_score)
      from public.event_participants ep where ep.instance_id = p_instance and ep.user_id = uid and ep.best_score is not null
    )
  );
end;
$$;

create or replace function public.claim_event_reward(p_instance uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  i public.event_instances;
  d public.event_definitions;
  ep public.event_participants;
  rnk int;
  entry jsonb;
  reward jsonb := '{"coins":0,"unlocks":[]}'::jsonb;
begin
  perform public._rate_limit('claim_event', 20, interval '1 minute');
  select * into i from public.event_instances where id = p_instance;
  if not found then
    raise exception 'not_found';
  end if;
  if i.ends_at > now() then
    raise exception 'not_finished';
  end if;
  select * into d from public.event_definitions where id = i.definition_id;
  select * into ep from public.event_participants where instance_id = i.id and user_id = uid;
  if not found or ep.best_score is null then
    raise exception 'not_eligible';
  end if;
  rnk := public._event_rank(i.id, uid);
  select e into entry from jsonb_array_elements(d.rewards) e
    where rnk <= coalesce((e ->> 'rank_max')::int, 2147483647)
    order by coalesce((e ->> 'rank_max')::int, 2147483647) asc limit 1;
  if entry is not null then
    reward := coalesce(entry -> 'reward', reward);
  end if;
  if not public._try_reward(uid, 'event', i.id::text, reward || jsonb_build_object('rank', rnk)) then
    raise exception 'already_claimed';
  end if;
  perform public._grant_reward_titles(uid, reward, 'event');
  if entry ? 'title' then
    perform public._grant_title(uid, entry ->> 'title', 'event');
  end if;
  if rnk <= 3 then
    update public.player_stats set event_podiums = event_podiums + 1 where user_id = uid;
  end if;
  perform public._notify(uid, 'event_result', jsonb_build_object('instance_id', i.id, 'event', d.name, 'rank', rnk, 'text', d.name || ': Platz ' || rnk));
  return jsonb_build_object('rank', rnk, 'reward', reward);
end;
$$;

-- ───────────────────────────── Gemeinsame Aktivitäten ─────────────────────────────

create or replace function public._activity_target(a public.shared_activities)
returns int language sql stable security definer set search_path = public as $$
  select case a.kind
    when 'training' then coalesce((a.params ->> 'target_sets')::int, 4) * (select count(*)::int from public.activity_participants p where p.activity_id = a.id)
    when 'jogging' then coalesce((a.params ->> 'target_laps')::int, 3) * (select count(*)::int from public.activity_participants p where p.activity_id = a.id)
    else (select count(*)::int from public.activity_participants p where p.activity_id = a.id)
  end;
$$;

create or replace function public._activity_progress(a public.shared_activities)
returns int language sql stable security definer set search_path = public as $$
  select case a.kind
    when 'training' then (select coalesce(sum(successful_sets), 0)::int from public.activity_participants p where p.activity_id = a.id)
    when 'jogging' then (select coalesce(sum(laps), 0)::int from public.activity_participants p where p.activity_id = a.id)
    else (select count(*)::int from public.activity_participants p where p.activity_id = a.id and p.laps >= 1)
  end;
$$;

-- Lazy: laufende Aktivität beenden, wenn Ziel erreicht oder Zeit abgelaufen.
create or replace function public._activity_refresh(p_activity uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.shared_activities;
begin
  select * into a from public.shared_activities where id = p_activity for update;
  if not found or a.status <> 'running' then
    return;
  end if;
  if now() > a.ends_at or public._activity_progress(a) >= public._activity_target(a) then
    update public.shared_activities set status = 'finished', finished_at = now() where id = a.id;
  end if;
end;
$$;

create or replace function public._activity_json(p_viewer uuid, p_activity uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', a.id,
    'kind', a.kind,
    'host_id', a.host_id,
    'room_id', a.room_id,
    'status', a.status,
    'params', a.params,
    'created_at', a.created_at,
    'started_at', a.started_at,
    'ends_at', a.ends_at,
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'player', public._player_summary(p_viewer, p.user_id),
        'joined_at', p.joined_at,
        'progress', jsonb_build_object('sets', p.sets, 'successful_sets', p.successful_sets, 'reps', p.reps, 'laps', p.laps, 'best_lap', p.best_lap, 'distance', p.distance),
        'completed', p.completed,
        'reward_claimed', exists (select 1 from public.reward_transactions t where t.user_id = p.user_id and t.source = 'activity' and t.source_key = a.id::text)
      ) order by p.joined_at)
      from public.activity_participants p where p.activity_id = a.id
    ), '[]'::jsonb),
    'group_target', public._activity_target(a),
    'group_progress', public._activity_progress(a)
  )
  from public.shared_activities a where a.id = p_activity;
$$;

create or replace function public.create_activity(p_kind text, p_params jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  room uuid;
  params jsonb := '{}'::jsonb;
  inp jsonb := case when jsonb_typeof(p_params) = 'object' then p_params else '{}'::jsonb end;
  aid uuid;
  maxp int := public._cfg_num('activity_max_participants', 6)::int;
begin
  perform public._rate_limit('create_activity', 10, interval '10 minutes');
  if p_kind not in ('training', 'jogging', 'race') then
    raise exception 'implausible';
  end if;
  select room_id into room from public.room_members where user_id = uid and last_seen > now() - interval '2 minutes';
  if room is null then
    raise exception 'not_allowed';
  end if;
  if p_kind = 'training' then
    if inp ? 'exercise_id' and not exists (select 1 from public.game_exercises where id = inp ->> 'exercise_id') then
      raise exception 'implausible';
    end if;
    params := jsonb_build_object('target_sets', least(greatest(coalesce((inp ->> 'target_sets')::int, 4), 1), 10));
    if inp ? 'exercise_id' then
      params := params || jsonb_build_object('exercise_id', inp ->> 'exercise_id');
    end if;
  elsif p_kind = 'jogging' then
    params := jsonb_build_object('target_laps', least(greatest(coalesce((inp ->> 'target_laps')::int, 3), 1), 10));
  end if;
  params := params || jsonb_build_object('max_participants', least(greatest(coalesce((inp ->> 'max_participants')::int, maxp), 2), maxp));
  -- Eine offene Aktivität pro Host
  update public.shared_activities set status = 'cancelled', finished_at = now()
    where host_id = uid and status = 'lobby';
  if exists (select 1 from public.shared_activities where host_id = uid and status = 'running' and ends_at > now()) then
    raise exception 'request_exists';
  end if;
  insert into public.shared_activities (kind, host_id, room_id, params) values (p_kind, uid, room, params) returning id into aid;
  insert into public.activity_participants (activity_id, user_id) values (aid, uid);
  return public._activity_json(uid, aid);
end;
$$;

create or replace function public.join_activity(p_activity uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  a public.shared_activities;
begin
  perform public._rate_limit('join_activity', 20, interval '1 minute');
  select * into a from public.shared_activities where id = p_activity for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.activity_participants where activity_id = a.id and user_id = uid) then
    return public._activity_json(uid, a.id);
  end if;
  if a.status <> 'lobby' then
    raise exception 'activity_not_open';
  end if;
  if public._is_blocked_either(uid, a.host_id) then
    raise exception 'blocked';
  end if;
  if (select count(*) from public.activity_participants where activity_id = a.id) >= coalesce((a.params ->> 'max_participants')::int, 6) then
    raise exception 'activity_full';
  end if;
  insert into public.activity_participants (activity_id, user_id) values (a.id, uid);
  return public._activity_json(uid, a.id);
end;
$$;

create or replace function public.leave_activity(p_activity uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  a public.shared_activities;
begin
  select * into a from public.shared_activities where id = p_activity for update;
  if not found then
    raise exception 'not_found';
  end if;
  if a.status = 'lobby' then
    if a.host_id = uid then
      update public.shared_activities set status = 'cancelled', finished_at = now() where id = a.id;
    else
      delete from public.activity_participants where activity_id = a.id and user_id = uid;
    end if;
  else
    -- Laufende Aktivität: Fortschritt bleibt erhalten; Teilnehmer ohne Ergebnisse werden entfernt.
    delete from public.activity_participants where activity_id = a.id and user_id = uid and valid_results = 0;
  end if;
end;
$$;

create or replace function public.start_activity(p_activity uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  a public.shared_activities;
begin
  select * into a from public.shared_activities where id = p_activity for update;
  if not found then
    raise exception 'not_found';
  end if;
  if a.host_id <> uid then
    raise exception 'not_allowed';
  end if;
  if a.status <> 'lobby' then
    raise exception 'activity_not_open';
  end if;
  update public.shared_activities
    set status = 'running', started_at = now(),
        ends_at = now() + case when a.kind = 'race' then interval '10 minutes' else interval '30 minutes' end
    where id = a.id;
  return public._activity_json(uid, a.id);
end;
$$;

create or replace function public.get_activity(p_activity uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  res jsonb;
begin
  perform public._activity_refresh(p_activity);
  res := public._activity_json(uid, p_activity);
  if res is null then
    raise exception 'not_found';
  end if;
  return res;
end;
$$;

create or replace function public._activity_apply(p_user uuid, p_params jsonb, p_kind text, p_vals jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.shared_activities;
  p public.activity_participants;
  aid uuid;
  succ boolean;
  secs numeric;
  done boolean;
begin
  if p_params ->> 'activity_id' is null then
    return null;
  end if;
  aid := (p_params ->> 'activity_id')::uuid;
  select * into a from public.shared_activities where id = aid for update;
  if not found or a.status <> 'running' or now() > a.ends_at then
    return null;
  end if;
  select * into p from public.activity_participants where activity_id = aid and user_id = p_user for update;
  if not found then
    return null;
  end if;
  if a.kind = 'training' and p_kind = 'training_set' then
    succ := coalesce((p_vals ->> 'successful')::boolean, false);
    update public.activity_participants
      set sets = sets + 1,
          successful_sets = successful_sets + (case when succ then 1 else 0 end),
          reps = reps + (case when succ then coalesce((p_vals ->> 'reps')::int, 0) else 0 end),
          valid_results = valid_results + (case when succ then 1 else 0 end),
          completed = (successful_sets + (case when succ then 1 else 0 end)) >= coalesce((a.params ->> 'target_sets')::int, 4)
      where activity_id = aid and user_id = p_user
      returning completed into done;
  elsif a.kind = 'jogging' and p_kind = 'jog_lap' then
    secs := (p_vals ->> 'seconds')::numeric;
    update public.activity_participants
      set laps = laps + 1, distance = distance + 400, best_lap = least(coalesce(best_lap, secs), secs),
          valid_results = valid_results + 1,
          completed = laps + 1 >= coalesce((a.params ->> 'target_laps')::int, 3)
      where activity_id = aid and user_id = p_user
      returning completed into done;
  elsif a.kind = 'race' and p_kind = 'jog_lap' then
    secs := (p_vals ->> 'seconds')::numeric;
    if p.laps = 0 then
      update public.activity_participants
        set laps = 1, distance = 400, best_lap = secs, valid_results = valid_results + 1, completed = true
        where activity_id = aid and user_id = p_user;
    end if;
    done := true;
  else
    return null;
  end if;
  perform public._activity_refresh(aid);
  return jsonb_build_object('activity_id', aid, 'completed', coalesce(done, false));
end;
$$;

create or replace function public.claim_activity_reward(p_activity uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  a public.shared_activities;
  p public.activity_participants;
  reward jsonb := '{"coins":60,"unlocks":[]}'::jsonb;
begin
  perform public._rate_limit('claim_activity', 20, interval '1 minute');
  perform public._activity_refresh(p_activity);
  select * into a from public.shared_activities where id = p_activity;
  if not found then
    raise exception 'not_found';
  end if;
  if a.status <> 'finished' then
    raise exception 'not_finished';
  end if;
  select * into p from public.activity_participants where activity_id = a.id and user_id = uid;
  if not found then
    raise exception 'not_eligible';
  end if;
  -- Anti-Idle: eigene gültige Ergebnisse nötig.
  if p.valid_results < (case when a.kind = 'race' then 1 else 2 end) then
    raise exception 'not_eligible';
  end if;
  if a.kind in ('training', 'jogging') and public._activity_progress(a) < public._activity_target(a) then
    raise exception 'not_eligible';
  end if;
  if not public._try_reward(uid, 'activity', a.id::text, reward) then
    raise exception 'already_claimed';
  end if;
  perform public._add_season_points(uid, 25);
  update public.player_stats set shared_activities = shared_activities + 1 where user_id = uid;
  perform public._challenge_bump(uid, 'shared_activity', 1);
  return jsonb_build_object('reward', reward);
end;
$$;

-- ───────────────────────────── Freundschafts-Challenges ─────────────────────────────

create or replace function public._friend_challenge_json(p_viewer uuid, p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id,
    'metric', c.metric,
    'creator', public._player_summary(p_viewer, c.creator_id),
    'opponent', public._player_summary(p_viewer, c.opponent_id),
    'status', c.status,
    'starts_at', c.starts_at,
    'ends_at', c.ends_at,
    'creator_score', c.creator_score,
    'opponent_score', c.opponent_score,
    'winner_id', c.winner_id,
    'reward_claimed', exists (select 1 from public.reward_transactions t where t.user_id = p_viewer and t.source = 'friend_challenge' and t.source_key = c.id::text)
  )
  from public.friend_challenges c where c.id = p_id;
$$;

create or replace function public._friend_challenge_apply(p_user uuid, p_vals jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  c public.friend_challenges;
  v numeric;
  mine numeric;
  newv numeric;
begin
  for c in
    select * from public.friend_challenges
    where status = 'active' and p_user in (creator_id, opponent_id) and now() between starts_at and ends_at
    for update
  loop
    v := case c.metric
      when 'reps' then (p_vals ->> 'reps')::numeric
      when 'lap_time' then (p_vals ->> 'lap_seconds')::numeric
      when 'minigame_score' then (p_vals ->> 'score')::numeric
      when 'weekly_points' then (p_vals ->> 'points')::numeric
    end;
    if v is null or (c.metric <> 'lap_time' and v <= 0) then
      continue;
    end if;
    mine := case when p_user = c.creator_id then c.creator_score else c.opponent_score end;
    newv := case c.metric
      when 'lap_time' then least(coalesce(mine, v), v)
      when 'minigame_score' then greatest(coalesce(mine, 0), v)
      else coalesce(mine, 0) + v
    end;
    if p_user = c.creator_id then
      update public.friend_challenges set creator_score = newv where id = c.id;
    else
      update public.friend_challenges set opponent_score = newv where id = c.id;
    end if;
  end loop;
end;
$$;

create or replace function public._friend_challenges_finalize(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c public.friend_challenges;
  w uuid;
begin
  for c in
    select * from public.friend_challenges
    where status = 'active' and p_user in (creator_id, opponent_id) and ends_at <= now()
    for update
  loop
    w := null;
    if c.creator_score is not null and (c.opponent_score is null or
      (c.metric = 'lap_time' and c.creator_score < c.opponent_score) or (c.metric <> 'lap_time' and c.creator_score > c.opponent_score)) then
      w := c.creator_id;
    elsif c.opponent_score is not null and (c.creator_score is null or
      (c.metric = 'lap_time' and c.opponent_score < c.creator_score) or (c.metric <> 'lap_time' and c.opponent_score > c.creator_score)) then
      w := c.opponent_id;
    end if;
    update public.friend_challenges set status = 'finished', winner_id = w, finalized_at = now() where id = c.id;
    if w is not null then
      update public.player_stats set challenges_won = challenges_won + 1, challenges_completed = challenges_completed + 1 where user_id = w;
      perform public._lb_periods('challenges', w, 1, null, 'add');
    end if;
    perform public._notify(c.creator_id, 'challenge_result', jsonb_build_object('challenge_id', c.id, 'won', w = c.creator_id, 'text', case when w = c.creator_id then 'Challenge gewonnen!' when w is null then 'Challenge unentschieden.' else 'Challenge beendet.' end));
    perform public._notify(c.opponent_id, 'challenge_result', jsonb_build_object('challenge_id', c.id, 'won', w = c.opponent_id, 'text', case when w = c.opponent_id then 'Challenge gewonnen!' when w is null then 'Challenge unentschieden.' else 'Challenge beendet.' end));
  end loop;
end;
$$;

create or replace function public.create_friend_challenge(p_opponent uuid, p_metric text, p_hours int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  cid uuid;
begin
  perform public._rate_limit('friend_challenge', 10, interval '1 hour');
  if p_opponent = uid then
    raise exception 'self_action';
  end if;
  if p_metric not in ('reps', 'lap_time', 'minigame_score', 'weekly_points') or p_hours is null or p_hours < 1 or p_hours > 168 then
    raise exception 'implausible';
  end if;
  if not public._are_friends(uid, p_opponent) then
    raise exception 'not_friends';
  end if;
  perform public._may_invite(uid, p_opponent);
  if (select count(*) from public.friend_challenges
      where status in ('pending', 'active') and ((creator_id = uid and opponent_id = p_opponent) or (creator_id = p_opponent and opponent_id = uid))) >= 3 then
    raise exception 'request_exists';
  end if;
  insert into public.friend_challenges (metric, creator_id, opponent_id, hours) values (p_metric, uid, p_opponent, p_hours) returning id into cid;
  perform public._notify(p_opponent, 'challenge', jsonb_build_object('challenge_id', cid, 'metric', p_metric, 'from', public._player_summary(p_opponent, uid), 'text', 'fordert dich zu einer Challenge heraus.'));
  return public._friend_challenge_json(uid, cid);
end;
$$;

create or replace function public.respond_friend_challenge(p_challenge uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  c public.friend_challenges;
begin
  select * into c from public.friend_challenges where id = p_challenge and opponent_id = uid for update;
  if not found or c.status <> 'pending' then
    raise exception 'not_found';
  end if;
  if p_accept then
    if public._is_blocked_either(uid, c.creator_id) then
      raise exception 'blocked';
    end if;
    update public.friend_challenges set status = 'active', starts_at = now(), ends_at = now() + make_interval(hours => c.hours) where id = c.id;
    perform public._notify(c.creator_id, 'challenge', jsonb_build_object('challenge_id', c.id, 'from', public._player_summary(c.creator_id, uid), 'text', 'hat deine Challenge angenommen.'));
  else
    update public.friend_challenges set status = 'declined' where id = c.id;
  end if;
  return public._friend_challenge_json(uid, c.id);
end;
$$;

create or replace function public.get_friend_challenges()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  perform public._friend_challenges_finalize(uid);
  return coalesce((
    select jsonb_agg(public._friend_challenge_json(uid, x.id) order by x.created_at desc)
    from (
      select id, created_at from public.friend_challenges
      where uid in (creator_id, opponent_id) and status <> 'cancelled'
      order by created_at desc limit 30
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.claim_friend_challenge_reward(p_challenge uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  c public.friend_challenges;
  mine numeric;
  reward jsonb;
  pts int;
begin
  perform public._rate_limit('claim_friend_challenge', 20, interval '1 minute');
  perform public._friend_challenges_finalize(uid);
  select * into c from public.friend_challenges where id = p_challenge and uid in (creator_id, opponent_id);
  if not found then
    raise exception 'not_found';
  end if;
  if c.status <> 'finished' then
    raise exception 'not_finished';
  end if;
  mine := case when uid = c.creator_id then c.creator_score else c.opponent_score end;
  if mine is null then
    raise exception 'not_eligible';
  end if;
  if c.winner_id = uid then
    reward := '{"coins":100,"unlocks":[]}'::jsonb;
    pts := 30;
  elsif c.winner_id is null then
    reward := '{"coins":50,"unlocks":[]}'::jsonb;
    pts := 15;
  else
    reward := '{"coins":25,"unlocks":[]}'::jsonb;
    pts := 10;
  end if;
  if not public._try_reward(uid, 'friend_challenge', c.id::text, reward) then
    raise exception 'already_claimed';
  end if;
  perform public._add_season_points(uid, pts);
  return jsonb_build_object('reward', reward);
end;
$$;

-- ───────────────────────────── Community-Ziele ─────────────────────────────

create or replace function public._community_apply(p_user uuid, p_metric text, p_amount numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g public.community_goals;
  res jsonb := '[]'::jsonb;
begin
  if p_amount is null or p_amount <= 0 then
    return res;
  end if;
  for g in
    select * from public.community_goals where metric = p_metric and now() between starts_at and ends_at for update
  loop
    update public.community_goals
      set progress = progress + p_amount,
          completed_at = case when completed_at is null and progress + p_amount >= target then now() else completed_at end
      where id = g.id;
    insert into public.community_contributions as cc (goal_id, user_id, amount) values (g.id, p_user, p_amount)
    on conflict (goal_id, user_id) do update set amount = cc.amount + excluded.amount;
    res := res || jsonb_build_object('goal_id', g.id, 'contributed', p_amount);
  end loop;
  return res;
end;
$$;

create or replace function public.get_community_goals()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', g.id,
      'title', g.title,
      'description', g.description,
      'metric', g.metric,
      'target', g.target,
      'progress', g.progress,
      'starts_at', g.starts_at,
      'ends_at', g.ends_at,
      'completed_at', g.completed_at,
      'my_contribution', coalesce((select amount from public.community_contributions c where c.goal_id = g.id and c.user_id = uid), 0),
      'reward', g.reward,
      'reward_claimed', exists (select 1 from public.reward_transactions t where t.user_id = uid and t.source = 'community' and t.source_key = g.id::text),
      'unlock_key', g.unlock_key
    ) order by g.completed_at nulls first, g.ends_at)
    from public.community_goals g
    where g.starts_at <= now() and g.ends_at > now() - interval '30 days'
  ), '[]'::jsonb);
end;
$$;

create or replace function public.claim_community_reward(p_goal uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  g public.community_goals;
  contributed numeric;
begin
  perform public._rate_limit('claim_community', 20, interval '1 minute');
  select * into g from public.community_goals where id = p_goal;
  if not found then
    raise exception 'not_found';
  end if;
  if g.completed_at is null then
    raise exception 'not_finished';
  end if;
  select amount into contributed from public.community_contributions where goal_id = g.id and user_id = uid;
  if coalesce(contributed, 0) <= 0 then
    raise exception 'not_eligible';
  end if;
  if not public._try_reward(uid, 'community', g.id::text, g.reward) then
    raise exception 'already_claimed';
  end if;
  perform public._grant_reward_titles(uid, g.reward, 'community');
  return jsonb_build_object('reward', g.reward);
end;
$$;
