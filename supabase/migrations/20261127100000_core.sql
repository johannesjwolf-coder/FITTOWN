-- FitTown 2.0 – Kern: Konfiguration, Hilfsfunktionen, Profile, verifizierte Statistiken, Cloud-Speicherstände,
-- Belohnungs-Transaktionen und Rate Limits.
-- Sicherheitsprinzip: RLS auf jeder Tabelle; Clients schreiben nur player_saves direkt, alles andere über
-- SECURITY-DEFINER-Funktionen mit festem search_path (siehe 20261127109000_grants.sql).

-- ───────────────────────────── Konfiguration ─────────────────────────────

create table public.game_config (
  key text primary key,
  value jsonb not null
);
alter table public.game_config enable row level security;

insert into public.game_config (key, value) values
  ('room_capacity', '20'),
  ('season_length_days', '30'),
  ('season_epoch', '"2026-01-05T00:00:00Z"'),
  ('min_lap_seconds', '12'),
  ('session_ttl_minutes', '20'),
  ('activity_max_participants', '6'),
  ('club_max_members', '30'),
  ('max_level', '150')
on conflict (key) do nothing;

create or replace function public._cfg_num(p_key text, p_default numeric)
returns numeric language sql stable set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.game_config where key = p_key), p_default);
$$;

create or replace function public._cfg_text(p_key text, p_default text)
returns text language sql stable set search_path = public as $$
  select coalesce((select value #>> '{}' from public.game_config where key = p_key), p_default);
$$;

-- ───────────────────────────── Zeit-Schlüssel (UTC) ─────────────────────────────

create or replace function public._day_key(p_ts timestamptz default now())
returns text language sql stable as $$
  select to_char(p_ts at time zone 'utc', 'YYYY-MM-DD');
$$;

create or replace function public._week_key(p_ts timestamptz default now())
returns text language sql stable as $$
  select to_char(p_ts at time zone 'utc', 'IYYY-"W"IW');
$$;

-- ───────────────────────────── Progression (muss dem Client entsprechen) ─────────────────────────────

-- xpToNext(L) = round(100 + 40 * (L-1)^1.2), Maximallevel 150
create or replace function public._xp_to_next(p_level int)
returns bigint language sql immutable as $$
  select round((100 + 40 * power(greatest(p_level - 1, 0)::numeric, 1.2::numeric)))::bigint;
$$;

create or replace function public._level_for_xp(p_xp bigint)
returns int language plpgsql immutable as $$
declare
  l int := 1;
  rem bigint := greatest(coalesce(p_xp, 0), 0);
  need bigint;
begin
  loop
    exit when l >= 150;
    need := public._xp_to_next(l);
    exit when rem < need;
    rem := rem - need;
    l := l + 1;
  end loop;
  return l;
end;
$$;

-- Skill: xpToNext(L) = round(60 * L^1.35), Maximum 20
create or replace function public._skill_level_for_xp(p_xp bigint)
returns int language plpgsql immutable as $$
declare
  l int := 1;
  rem bigint := greatest(coalesce(p_xp, 0), 0);
  need bigint;
begin
  loop
    exit when l >= 20;
    need := round(60 * power(l::numeric, 1.35::numeric))::bigint;
    exit when rem < need;
    rem := rem - need;
    l := l + 1;
  end loop;
  return l;
end;
$$;

-- Karrierestufe aus dem verifizierten Level (Meilensteine sind lokaler Fortschritt).
create or replace function public._tier_for_level(p_level int)
returns text language sql immutable as $$
  select case
    when p_level >= 100 then 'legend'
    when p_level >= 75 then 'diamond'
    when p_level >= 50 then 'platinum'
    when p_level >= 35 then 'gold'
    when p_level >= 20 then 'silver'
    when p_level >= 10 then 'bronze'
    else 'rookie'
  end;
$$;

-- ───────────────────────────── Profile ─────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  display_name text not null check (char_length(display_name) between 2 and 24),
  appearance jsonb not null default '{}'::jsonb,
  level int not null default 1,
  verified_xp bigint not null default 0,
  career_tier text not null default 'rookie',
  title text,
  prestige int not null default 0,
  privacy jsonb not null default '{"online_status":"friends","show_on_leaderboards":true,"profile_public":true,"friend_requests":"everyone","invites":"friends"}'::jsonb,
  status text not null default 'online' check (status in ('online', 'gym', 'jogging', 'home', 'busy', 'invisible')),
  play_seconds bigint not null default 0,
  is_banned boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  username_changed_at timestamptz
);
create unique index profiles_username_lower_idx on public.profiles (lower(username));
create index profiles_display_name_lower_idx on public.profiles (lower(display_name));
alter table public.profiles enable row level security;
-- Eigene Zeile lesen; fremde Profile nur über RPCs (Privatsphäre-Filter für Online-Status/last_seen).
create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));

-- ───────────────────────────── Verifizierte Statistiken & Rekorde ─────────────────────────────

create table public.player_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  verified_xp bigint not null default 0,
  level int not null default 1,
  skill_xp jsonb not null default '{}'::jsonb,
  total_sets int not null default 0,
  successful_sets int not null default 0,
  total_reps int not null default 0,
  perfect_reps int not null default 0,
  laps int not null default 0,
  jog_distance bigint not null default 0,
  best_lap_seconds numeric,
  best_bench numeric,
  best_lat numeric,
  best_curl numeric,
  best_treadmill_distance numeric,
  best_minigame_score numeric,
  shifts int not null default 0,
  meals_cooked int not null default 0,
  challenges_completed int not null default 0,
  challenges_won int not null default 0,
  online_challenges int not null default 0,
  achievements_verified int not null default 0,
  shared_activities int not null default 0,
  events_joined int not null default 0,
  event_podiums int not null default 0,
  clubs_founded int not null default 0,
  updated_at timestamptz
);
alter table public.player_stats enable row level security;
create policy player_stats_select_own on public.player_stats for select to authenticated using (user_id = (select auth.uid()));

create table public.player_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  value numeric not null,
  achieved_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.player_records enable row level security;
create policy player_records_select_own on public.player_records for select to authenticated using (user_id = (select auth.uid()));

-- Tägliche Zähler (UTC) für Anti-Farming, Saison-Deckel und Abwechslungsbonus.
create table public.player_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key text not null,
  counters jsonb not null default '{}'::jsonb,
  primary key (user_id, day_key)
);
alter table public.player_daily enable row level security;

-- ───────────────────────────── Cloud-Speicherstände ─────────────────────────────

create table public.player_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  save_version int not null default 1,
  saved_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  device text check (device is null or char_length(device) <= 120),
  constraint player_saves_payload_size check (pg_column_size(data) < 600000)
);
alter table public.player_saves enable row level security;
create policy player_saves_select_own on public.player_saves for select to authenticated using (user_id = (select auth.uid()));
create policy player_saves_insert_own on public.player_saves for insert to authenticated with check (user_id = (select auth.uid()));
create policy player_saves_update_own on public.player_saves for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy player_saves_delete_own on public.player_saves for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public._touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger player_saves_touch before insert or update on public.player_saves for each row execute function public._touch_updated_at();

-- ───────────────────────────── Belohnungen (Idempotenz) ─────────────────────────────

create table public.reward_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,
  source_key text not null,
  amounts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, source, source_key)
);
alter table public.reward_transactions enable row level security;
create policy reward_transactions_select_own on public.reward_transactions for select to authenticated using (user_id = (select auth.uid()));

-- Gibt true zurück, wenn die Belohnung neu gebucht wurde (false = bereits vorhanden).
create or replace function public._try_reward(p_user uuid, p_source text, p_key text, p_amounts jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  insert into public.reward_transactions (user_id, source, source_key, amounts)
  values (p_user, p_source, p_key, coalesce(p_amounts, '{}'::jsonb))
  on conflict (user_id, source, source_key) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ───────────────────────────── Rate Limits ─────────────────────────────

create table public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_start timestamptz not null default now(),
  count int not null default 0,
  primary key (user_id, action)
);
alter table public.rate_limits enable row level security;

create or replace function public._rate_limit(p_action text, p_max int, p_window interval)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.rate_limits;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  insert into public.rate_limits as rl (user_id, action, window_start, count)
  values (uid, p_action, now(), 1)
  on conflict (user_id, action) do update
    set count = case when rl.window_start < now() - p_window then 1 else rl.count + 1 end,
        window_start = case when rl.window_start < now() - p_window then now() else rl.window_start end
  returning * into r;
  if r.count > p_max then
    raise exception 'rate_limited';
  end if;
end;
$$;

-- ───────────────────────────── Identität ─────────────────────────────

create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;

create or replace function public._uid()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  return uid;
end;
$$;

-- Angemeldet + Profil vorhanden + nicht gesperrt.
create or replace function public._me()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := public._uid();
  banned boolean;
begin
  select is_banned into banned from public.profiles where id = uid;
  if not found then
    raise exception 'profile_missing';
  end if;
  if banned then
    raise exception 'banned';
  end if;
  return uid;
end;
$$;

create or replace function public._is_admin(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = p_user);
$$;

-- ───────────────────────────── JSON-Bausteine ─────────────────────────────

create or replace function public._stats_json(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'verified_xp', s.verified_xp,
    'level', s.level,
    'total_sets', s.total_sets,
    'total_reps', s.total_reps,
    'perfect_reps', s.perfect_reps,
    'laps', s.laps,
    'jog_distance', s.jog_distance,
    'best_lap_seconds', s.best_lap_seconds,
    'best_bench', s.best_bench,
    'best_lat', s.best_lat,
    'best_curl', s.best_curl,
    'best_treadmill_distance', s.best_treadmill_distance,
    'best_minigame_score', s.best_minigame_score,
    'challenges_completed', s.challenges_completed,
    'achievements_verified', s.achievements_verified,
    'shared_activities', s.shared_activities,
    'events_joined', s.events_joined,
    'updated_at', s.updated_at
  )
  from public.player_stats s where s.user_id = p_user;
$$;
