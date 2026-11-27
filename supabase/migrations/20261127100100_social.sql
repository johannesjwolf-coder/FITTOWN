-- FitTown 2.0 – Social: Freundschaften, Anfragen, Blockieren, Melden, Einladungen, Benachrichtigungen,
-- Club- und Raum-Tabellen sowie JSON-Bausteine (PlayerSummary, Profile, ClubSummary) und Account-Funktionen.

-- ───────────────────────────── Tabellen ─────────────────────────────

create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_id <> to_id)
);
create unique index friend_requests_pending_pair_idx on public.friend_requests (least(from_id, to_id), greatest(from_id, to_id)) where status = 'pending';
create index friend_requests_to_idx on public.friend_requests (to_id) where status = 'pending';
create index friend_requests_from_idx on public.friend_requests (from_id) where status = 'pending';
alter table public.friend_requests enable row level security;

create table public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index friendships_user_b_idx on public.friendships (user_b);
alter table public.friendships enable row level security;

create table public.player_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index player_blocks_blocked_idx on public.player_blocks (blocked_id);
alter table public.player_blocks enable row level security;

create table public.player_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  reported_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 40),
  details text not null default '' check (char_length(details) <= 1000),
  context jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'dismissed', 'warned', 'banned')),
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz
);
create index player_reports_status_idx on public.player_reports (status, created_at);
alter table public.player_reports enable row level security;

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('join_world', 'training', 'jogging', 'race', 'challenge', 'club')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  check (from_id <> to_id)
);
create index invitations_to_idx on public.invitations (to_id, status);
create index invitations_from_idx on public.invitations (from_id, created_at);
alter table public.invitations enable row level security;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
-- Eigene Benachrichtigungen lesen (auch für Realtime postgres_changes).
create policy notifications_select_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- Clubs (Funktionen in 20261127100500_clubs.sql)
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 24),
  tag text not null check (tag ~ '^[A-Z0-9]{2,5}$'),
  logo jsonb not null default '{"icon":"club_dumbbell","color":"#d0573f"}'::jsonb,
  description text not null default '' check (char_length(description) <= 200),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  owner_id uuid not null references auth.users (id) on delete cascade,
  xp bigint not null default 0,
  level int not null default 1,
  created_at timestamptz not null default now()
);
create unique index clubs_name_lower_idx on public.clubs (lower(name));
create unique index clubs_tag_idx on public.clubs (tag);
alter table public.clubs enable row level security;

create table public.club_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now()
);
create index club_members_club_idx on public.club_members (club_id);
alter table public.club_members enable row level security;

create table public.club_join_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index club_join_requests_pending_idx on public.club_join_requests (club_id, user_id) where status = 'pending';
alter table public.club_join_requests enable row level security;

create table public.club_member_weekly (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null,
  points int not null default 0,
  primary key (club_id, user_id, week_key)
);
create index club_member_weekly_week_idx on public.club_member_weekly (week_key, club_id);
alter table public.club_member_weekly enable row level security;

create table public.club_weekly (
  club_id uuid not null references public.clubs (id) on delete cascade,
  week_key text not null,
  completed_at timestamptz,
  primary key (club_id, week_key)
);
alter table public.club_weekly enable row level security;

-- Räume/Instanzen (Funktionen in 20261127100200_world_realtime.sql)
create table public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  world text not null default 'fittown',
  instance_no int not null,
  capacity int not null default 20,
  created_at timestamptz not null default now(),
  unique (world, instance_no)
);
alter table public.game_rooms enable row level security;

create table public.room_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  room_id uuid not null references public.game_rooms (id) on delete cascade,
  map text not null default 'town' check (map in ('town', 'home', 'gym', 'market', 'park')),
  status text not null default 'online',
  activity text,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index room_members_room_idx on public.room_members (room_id, last_seen);
alter table public.room_members enable row level security;
-- Eigene Zeile lesbar – Grundlage der Realtime-Autorisierung.
create policy room_members_select_own on public.room_members for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────────── Beziehungen ─────────────────────────────

create or replace function public._are_friends(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships where user_a = least(p_a, p_b) and user_b = greatest(p_a, p_b));
$$;

create or replace function public._is_blocked_either(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.player_blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

create or replace function public._relation(p_viewer uuid, p_target uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when p_viewer = p_target then 'self'
    when exists (select 1 from public.player_blocks where blocker_id = p_viewer and blocked_id = p_target) then 'blocked'
    when public._are_friends(p_viewer, p_target) then 'friend'
    when exists (select 1 from public.friend_requests where from_id = p_viewer and to_id = p_target and status = 'pending') then 'request_sent'
    when exists (select 1 from public.friend_requests where from_id = p_target and to_id = p_viewer and status = 'pending') then 'request_received'
    else 'none'
  end;
$$;

-- Online-Präsenz eines Spielers aus Sicht von p_viewer (null = nicht sichtbar laut Privatsphäre).
create or replace function public._presence(p_viewer uuid, p_target uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  prof public.profiles;
  m public.room_members;
  vis text;
  is_online boolean;
begin
  select * into prof from public.profiles where id = p_target;
  if not found then
    return null;
  end if;
  if p_viewer <> p_target then
    if public._is_blocked_either(p_viewer, p_target) or prof.status = 'invisible' then
      return null;
    end if;
    vis := coalesce(prof.privacy ->> 'online_status', 'friends');
    if vis = 'nobody' or (vis = 'friends' and not public._are_friends(p_viewer, p_target)) then
      return null;
    end if;
  end if;
  select * into m from public.room_members where user_id = p_target;
  is_online := found and m.last_seen > now() - interval '60 seconds';
  return jsonb_build_object(
    'online', is_online,
    'status', prof.status,
    'map', case when is_online then m.map end,
    'room_id', case when is_online then m.room_id end,
    'last_seen', coalesce(m.last_seen, prof.last_seen_at)
  );
end;
$$;

create or replace function public._club_summary(p_club uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'tag', c.tag,
    'logo', c.logo,
    'description', c.description,
    'visibility', c.visibility,
    'level', c.level,
    'xp', c.xp,
    'members', (select count(*) from public.club_members m where m.club_id = c.id),
    'max_members', public._cfg_num('club_max_members', 30)::int
  )
  from public.clubs c where c.id = p_club;
$$;

create or replace function public._player_summary(p_viewer uuid, p_target uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'display_name', p.display_name,
    'appearance', p.appearance,
    'level', p.level,
    'career_tier', p.career_tier,
    'title', p.title,
    'club_tag', (select c.tag from public.club_members cm join public.clubs c on c.id = cm.club_id where cm.user_id = p.id),
    'prestige', p.prestige,
    'presence', public._presence(p_viewer, p.id),
    'relation', public._relation(p_viewer, p.id)
  )
  from public.profiles p where p.id = p_target;
$$;

create or replace function public._profile_json(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'display_name', p.display_name,
    'appearance', p.appearance,
    'level', p.level,
    'verified_xp', p.verified_xp,
    'career_tier', p.career_tier,
    'title', p.title,
    'prestige', p.prestige,
    'club_id', cm.club_id,
    'club_tag', c.tag,
    'privacy', p.privacy,
    'status', p.status,
    'play_seconds', p.play_seconds,
    'created_at', p.created_at
  )
  from public.profiles p
  left join public.club_members cm on cm.user_id = p.id
  left join public.clubs c on c.id = cm.club_id
  where p.id = p_user;
$$;

create or replace function public._notify(p_user uuid, p_kind text, p_payload jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, payload) values (p_user, p_kind, coalesce(p_payload, '{}'::jsonb));
$$;

-- Validiert ein Charakteraussehen: alle Schlüssel vorhanden, Werte kurze IDs.
create or replace function public._clean_appearance(p_app jsonb)
returns jsonb language plpgsql immutable as $$
declare
  keys text[] := array['bodyType', 'skinTone', 'hairStyle', 'hairColor', 'top', 'topColor', 'bottom', 'bottomColor', 'shoes', 'shoesColor', 'accessory', 'accessoryColor'];
  k text;
  v text;
  res jsonb := '{}'::jsonb;
begin
  if p_app is null or jsonb_typeof(p_app) <> 'object' then
    raise exception 'implausible';
  end if;
  foreach k in array keys loop
    v := p_app ->> k;
    if v is null or v !~ '^[a-z0-9_]{1,24}$' then
      raise exception 'implausible';
    end if;
    res := res || jsonb_build_object(k, v);
  end loop;
  return res;
end;
$$;

-- ───────────────────────────── Account & Profil ─────────────────────────────

create or replace function public.get_my_account()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._uid();
  prof public.profiles;
  my_club uuid;
begin
  select * into prof from public.profiles where id = uid;
  if found and prof.is_banned then
    raise exception 'banned';
  end if;
  select club_id into my_club from public.club_members where user_id = uid;
  return jsonb_build_object(
    'profile', case when prof.id is null then null else public._profile_json(uid) end,
    'needs_username', prof.id is null,
    'stats', public._stats_json(uid),
    'unread_notifications', (select count(*) from public.notifications where user_id = uid and read_at is null),
    'club', case when my_club is null then null else public._club_summary(my_club) end,
    'is_admin', public._is_admin(uid),
    'server_time', now()
  );
end;
$$;

create or replace function public.claim_username(p_username text, p_display_name text, p_appearance jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._uid();
  uname text := trim(coalesce(p_username, ''));
  dname text := trim(coalesce(p_display_name, ''));
  app jsonb;
  prof public.profiles;
begin
  perform public._rate_limit('claim_username', 10, interval '1 hour');
  if uname !~ '^[A-Za-z0-9_]{3,16}$' then
    raise exception 'invalid_username';
  end if;
  if char_length(dname) < 2 or char_length(dname) > 24 then
    raise exception 'invalid_display_name';
  end if;
  app := public._clean_appearance(p_appearance);
  if exists (select 1 from public.profiles where lower(username) = lower(uname) and id <> uid) then
    raise exception 'username_taken';
  end if;
  select * into prof from public.profiles where id = uid;
  begin
    if found then
      if prof.is_banned then
        raise exception 'banned';
      end if;
      update public.profiles
        set username = uname,
            display_name = dname,
            appearance = app,
            username_changed_at = case when lower(username) <> lower(uname) then now() else username_changed_at end
        where id = uid;
    else
      insert into public.profiles (id, username, display_name, appearance, last_seen_at)
      values (uid, uname, dname, app, now());
    end if;
  exception when unique_violation then
    raise exception 'username_taken';
  end;
  insert into public.player_stats (user_id, updated_at) values (uid, now()) on conflict (user_id) do nothing;
  insert into public.player_titles (user_id, title_id, source) values (uid, 'rookie', 'start') on conflict do nothing;
  return public._profile_json(uid);
end;
$$;

create or replace function public.update_profile(
  p_display_name text default null,
  p_appearance jsonb default null,
  p_privacy jsonb default null,
  p_status text default null,
  p_title text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  dname text;
  priv jsonb;
  merged jsonb;
begin
  perform public._rate_limit('update_profile', 30, interval '1 minute');
  if p_display_name is not null then
    dname := trim(p_display_name);
    if char_length(dname) < 2 or char_length(dname) > 24 then
      raise exception 'invalid_display_name';
    end if;
    update public.profiles set display_name = dname where id = uid;
  end if;
  if p_appearance is not null then
    update public.profiles set appearance = public._clean_appearance(p_appearance) where id = uid;
  end if;
  if p_privacy is not null then
    if jsonb_typeof(p_privacy) <> 'object' then
      raise exception 'implausible';
    end if;
    select privacy into priv from public.profiles where id = uid;
    merged := priv || (p_privacy - array(select k from jsonb_object_keys(p_privacy) k where k not in ('online_status', 'show_on_leaderboards', 'profile_public', 'friend_requests', 'invites')));
    if coalesce(merged ->> 'online_status', '') not in ('everyone', 'friends', 'nobody')
      or coalesce(merged ->> 'invites', '') not in ('everyone', 'friends', 'nobody')
      or coalesce(merged ->> 'friend_requests', '') not in ('everyone', 'nobody')
      or jsonb_typeof(merged -> 'show_on_leaderboards') <> 'boolean'
      or jsonb_typeof(merged -> 'profile_public') <> 'boolean' then
      raise exception 'implausible';
    end if;
    update public.profiles set privacy = merged where id = uid;
  end if;
  if p_status is not null then
    if p_status not in ('online', 'gym', 'jogging', 'home', 'busy', 'invisible') then
      raise exception 'implausible';
    end if;
    update public.profiles set status = p_status where id = uid;
  end if;
  if p_title is not null then
    if p_title = '' then
      update public.profiles set title = null where id = uid;
    elsif exists (select 1 from public.player_titles where user_id = uid and title_id = p_title) then
      update public.profiles set title = p_title where id = uid;
    else
      raise exception 'not_eligible';
    end if;
  end if;
  return public._profile_json(uid);
end;
$$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._uid();
  c record;
  heir uuid;
begin
  -- Eigene Clubs vor dem Löschen übergeben (ältestes Admin-/Mitglied) oder auflösen.
  for c in select id from public.clubs where owner_id = uid loop
    select user_id into heir from public.club_members
      where club_id = c.id and user_id <> uid
      order by (role = 'admin') desc, joined_at asc limit 1;
    if heir is null then
      delete from public.clubs where id = c.id;
    else
      update public.clubs set owner_id = heir where id = c.id;
      update public.club_members set role = 'owner' where user_id = heir;
    end if;
  end loop;
  delete from auth.users where id = uid;
end;
$$;

create or replace function public.get_public_profile(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  viewer uuid := public._me();
  prof public.profiles;
  can_see boolean;
  my_club uuid;
begin
  select * into prof from public.profiles where id = p_user_id;
  if not found or (prof.is_banned and viewer <> p_user_id) or public._is_blocked_either(viewer, p_user_id) then
    raise exception 'not_found';
  end if;
  can_see := viewer = p_user_id or coalesce((prof.privacy ->> 'profile_public')::boolean, true) or public._are_friends(viewer, p_user_id);
  select club_id into my_club from public.club_members where user_id = p_user_id;
  return public._player_summary(viewer, p_user_id) || jsonb_build_object(
    'created_at', prof.created_at,
    'play_seconds', prof.play_seconds,
    'stats', case when can_see then public._stats_json(p_user_id) end,
    'records', case when can_see then coalesce((
      select jsonb_agg(jsonb_build_object('key', r.key, 'value', r.value, 'achieved_at', r.achieved_at) order by r.key)
      from public.player_records r where r.user_id = p_user_id), '[]'::jsonb) end,
    'achievements', case when can_see then coalesce((
      select jsonb_agg(a.achievement_id order by a.unlocked_at)
      from public.player_achievements a where a.user_id = p_user_id and a.verified), '[]'::jsonb) end,
    'season_history', case when can_see then public._season_history(p_user_id) end,
    'club', case when my_club is null then null else public._club_summary(my_club) end
  );
end;
$$;

create or replace function public.search_players(p_query text, p_limit int default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  viewer uuid := public._me();
  q text := lower(trim(coalesce(p_query, '')));
  esc text;
begin
  perform public._rate_limit('search_players', 30, interval '1 minute');
  if char_length(q) < 2 then
    return '[]'::jsonb;
  end if;
  esc := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return coalesce((
    select jsonb_agg(public._player_summary(viewer, x.id) order by x.exact desc, x.level desc, x.username)
    from (
      select p.id, p.level, p.username, (lower(p.username) = q) as exact
      from public.profiles p
      where p.id <> viewer
        and not p.is_banned
        and not public._is_blocked_either(viewer, p.id)
        and (lower(p.username) like esc || '%' escape '\' or lower(p.display_name) like '%' || esc || '%' escape '\')
      order by (lower(p.username) = q) desc, p.level desc, p.username
      limit least(greatest(coalesce(p_limit, 20), 1), 50)
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ───────────────────────────── Freunde ─────────────────────────────

create or replace function public._request_json(p_viewer uuid, r public.friend_requests)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id,
    'from', public._player_summary(p_viewer, r.from_id),
    'to', public._player_summary(p_viewer, r.to_id),
    'created_at', r.created_at
  );
$$;

create or replace function public.get_social()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  return jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(s order by (s -> 'presence' ->> 'online')::boolean desc nulls last, s ->> 'display_name')
      from (
        select public._player_summary(uid, case when f.user_a = uid then f.user_b else f.user_a end) as s
        from public.friendships f where uid in (f.user_a, f.user_b)
      ) x
    ), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(public._request_json(uid, r) order by r.created_at desc)
      from public.friend_requests r
      where r.to_id = uid and r.status = 'pending' and not public._is_blocked_either(uid, r.from_id)
    ), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(public._request_json(uid, r) order by r.created_at desc)
      from public.friend_requests r
      where r.from_id = uid and r.status = 'pending'
    ), '[]'::jsonb),
    'blocked', coalesce((
      select jsonb_agg(public._player_summary(uid, b.blocked_id) order by b.created_at desc)
      from public.player_blocks b where b.blocker_id = uid
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public._make_friends(p_a uuid, p_b uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.friendships (user_a, user_b) values (least(p_a, p_b), greatest(p_a, p_b)) on conflict do nothing;
$$;

create or replace function public.send_friend_request(p_to uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  target public.profiles;
  reverse_req public.friend_requests;
  new_id uuid;
begin
  perform public._rate_limit('friend_request', 20, interval '1 hour');
  if p_to = uid then
    raise exception 'self_action';
  end if;
  select * into target from public.profiles where id = p_to;
  if not found or target.is_banned then
    raise exception 'not_found';
  end if;
  if public._is_blocked_either(uid, p_to) then
    raise exception 'blocked';
  end if;
  if public._are_friends(uid, p_to) then
    raise exception 'already_friends';
  end if;
  if exists (select 1 from public.friend_requests where from_id = uid and to_id = p_to and status = 'pending') then
    raise exception 'request_exists';
  end if;
  select * into reverse_req from public.friend_requests where from_id = p_to and to_id = uid and status = 'pending';
  if found then
    update public.friend_requests set status = 'accepted', responded_at = now() where id = reverse_req.id;
    perform public._make_friends(uid, p_to);
    perform public._notify(p_to, 'friend_accepted', jsonb_build_object('from', public._player_summary(p_to, uid), 'text', 'hat deine Freundschaftsanfrage angenommen.'));
    return jsonb_build_object('request_id', reverse_req.id, 'friendship', true);
  end if;
  if coalesce(target.privacy ->> 'friend_requests', 'everyone') = 'nobody' then
    raise exception 'not_allowed';
  end if;
  insert into public.friend_requests (from_id, to_id) values (uid, p_to) returning id into new_id;
  perform public._notify(p_to, 'friend_request', jsonb_build_object('request_id', new_id, 'from', public._player_summary(p_to, uid), 'text', 'möchte mit dir befreundet sein.'));
  return jsonb_build_object('request_id', new_id, 'friendship', false);
end;
$$;

create or replace function public.respond_friend_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  r public.friend_requests;
begin
  select * into r from public.friend_requests where id = p_request and to_id = uid and status = 'pending' for update;
  if not found then
    raise exception 'not_found';
  end if;
  if p_accept then
    if public._is_blocked_either(uid, r.from_id) then
      raise exception 'blocked';
    end if;
    update public.friend_requests set status = 'accepted', responded_at = now() where id = r.id;
    perform public._make_friends(uid, r.from_id);
    perform public._notify(r.from_id, 'friend_accepted', jsonb_build_object('from', public._player_summary(r.from_id, uid), 'text', 'hat deine Freundschaftsanfrage angenommen.'));
  else
    update public.friend_requests set status = 'declined', responded_at = now() where id = r.id;
  end if;
end;
$$;

create or replace function public.cancel_friend_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  update public.friend_requests set status = 'cancelled', responded_at = now()
    where id = p_request and from_id = uid and status = 'pending';
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

create or replace function public.remove_friend(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  delete from public.friendships where user_a = least(uid, p_user) and user_b = greatest(uid, p_user);
end;
$$;

create or replace function public.block_player(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  perform public._rate_limit('block_player', 30, interval '1 hour');
  if p_user = uid then
    raise exception 'self_action';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'not_found';
  end if;
  insert into public.player_blocks (blocker_id, blocked_id) values (uid, p_user) on conflict do nothing;
  delete from public.friendships where user_a = least(uid, p_user) and user_b = greatest(uid, p_user);
  update public.friend_requests set status = 'cancelled', responded_at = now()
    where status = 'pending' and ((from_id = uid and to_id = p_user) or (from_id = p_user and to_id = uid));
  update public.invitations set status = 'declined'
    where status = 'pending' and ((from_id = uid and to_id = p_user) or (from_id = p_user and to_id = uid));
end;
$$;

create or replace function public.unblock_player(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  delete from public.player_blocks where blocker_id = uid and blocked_id = p_user;
end;
$$;

create or replace function public.report_player(p_user uuid, p_reason text, p_details text, p_context jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  rid uuid;
begin
  perform public._rate_limit('report_player', 10, interval '1 hour');
  if p_user = uid then
    raise exception 'self_action';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'not_found';
  end if;
  if p_reason is null or char_length(trim(p_reason)) not between 1 and 40 or char_length(coalesce(p_details, '')) > 1000 then
    raise exception 'implausible';
  end if;
  insert into public.player_reports (reporter_id, reported_id, reason, details, context)
  values (uid, p_user, trim(p_reason), coalesce(p_details, ''), case when jsonb_typeof(p_context) = 'object' then p_context else '{}'::jsonb end)
  returning id into rid;
  return jsonb_build_object('report_id', rid);
end;
$$;

-- ───────────────────────────── Einladungen & Benachrichtigungen ─────────────────────────────

create or replace function public._may_invite(p_from uuid, p_to uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare
  target public.profiles;
  pref text;
begin
  select * into target from public.profiles where id = p_to;
  if not found or target.is_banned then
    raise exception 'not_found';
  end if;
  if public._is_blocked_either(p_from, p_to) then
    raise exception 'blocked';
  end if;
  pref := coalesce(target.privacy ->> 'invites', 'friends');
  if pref = 'nobody' or (pref = 'friends' and not public._are_friends(p_from, p_to)) then
    raise exception 'not_allowed';
  end if;
end;
$$;

create or replace function public.send_invitation(p_to uuid, p_kind text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  payload jsonb;
  m public.room_members;
  act record;
  aid uuid;
  cid uuid;
  ch record;
  inv_id uuid;
  note_kind text;
  txt text;
begin
  perform public._rate_limit('invite', 20, interval '10 minutes');
  if p_to = uid then
    raise exception 'self_action';
  end if;
  perform public._may_invite(uid, p_to);
  if p_kind = 'join_world' then
    select * into m from public.room_members where user_id = uid and last_seen > now() - interval '2 minutes';
    if not found then
      raise exception 'not_found';
    end if;
    payload := jsonb_build_object('room_id', m.room_id, 'map', m.map);
    txt := 'lädt dich in seine Welt ein.';
  elsif p_kind in ('training', 'jogging', 'race') then
    begin
      aid := (p_payload ->> 'activity_id')::uuid;
    exception when others then
      raise exception 'implausible';
    end;
    select a.* into act from public.shared_activities a
      where a.id = aid and a.kind = p_kind and a.status in ('lobby', 'running')
        and exists (select 1 from public.activity_participants ap where ap.activity_id = a.id and ap.user_id = uid);
    if not found then
      raise exception 'activity_not_open';
    end if;
    payload := jsonb_build_object('activity_id', aid, 'kind', p_kind, 'room_id', act.room_id);
    txt := case p_kind when 'training' then 'lädt dich zum gemeinsamen Training ein.' when 'jogging' then 'lädt dich zum gemeinsamen Joggen ein.' else 'fordert dich zu einem Rennen heraus.' end;
  elsif p_kind = 'challenge' then
    begin
      cid := (p_payload ->> 'challenge_id')::uuid;
    exception when others then
      raise exception 'implausible';
    end;
    select * into ch from public.friend_challenges where id = cid and creator_id = uid and opponent_id = p_to and status = 'pending';
    if not found then
      raise exception 'not_found';
    end if;
    payload := jsonb_build_object('challenge_id', cid, 'metric', ch.metric);
    txt := 'fordert dich zu einer Challenge heraus.';
  elsif p_kind = 'club' then
    select cm.club_id into cid from public.club_members cm where cm.user_id = uid and cm.role in ('owner', 'admin');
    if cid is null then
      raise exception 'not_club_admin';
    end if;
    if exists (select 1 from public.club_members where user_id = p_to) then
      raise exception 'already_in_club';
    end if;
    payload := jsonb_build_object('club_id', cid) || jsonb_build_object('club_name', (select name from public.clubs where id = cid), 'club_tag', (select tag from public.clubs where id = cid));
    txt := 'lädt dich in den Club ' || (payload ->> 'club_name') || ' ein.';
  else
    raise exception 'implausible';
  end if;
  if exists (
    select 1 from public.invitations
    where from_id = uid and to_id = p_to and kind = p_kind and status = 'pending'
      and expires_at > now() and created_at > now() - interval '2 minutes'
  ) then
    raise exception 'request_exists';
  end if;
  insert into public.invitations (from_id, to_id, kind, payload) values (uid, p_to, p_kind, payload) returning id into inv_id;
  note_kind := case p_kind when 'club' then 'club_invitation' when 'challenge' then 'challenge' else 'invitation' end;
  perform public._notify(p_to, note_kind, payload || jsonb_build_object('invitation_id', inv_id, 'kind', p_kind, 'from', public._player_summary(p_to, uid), 'text', txt));
  return jsonb_build_object('invitation_id', inv_id);
end;
$$;

create or replace function public.respond_invitation(p_invitation uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  inv public.invitations;
begin
  select * into inv from public.invitations where id = p_invitation and to_id = uid for update;
  if not found or inv.status <> 'pending' then
    raise exception 'not_found';
  end if;
  if inv.expires_at < now() then
    update public.invitations set status = 'expired' where id = inv.id;
    raise exception 'not_found';
  end if;
  if p_accept then
    if public._is_blocked_either(uid, inv.from_id) then
      raise exception 'blocked';
    end if;
    if inv.kind = 'club' then
      perform public._club_add_member((inv.payload ->> 'club_id')::uuid, uid, 'member');
    end if;
    update public.invitations set status = 'accepted' where id = inv.id;
    perform public._notify(inv.from_id, 'system', jsonb_build_object('from', public._player_summary(inv.from_id, uid), 'kind', inv.kind, 'text', 'hat deine Einladung angenommen.'));
  else
    update public.invitations set status = 'declined' where id = inv.id;
  end if;
  return jsonb_build_object('kind', inv.kind, 'payload', inv.payload);
end;
$$;

create or replace function public.get_notifications(p_limit int default 30)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'payload', n.payload, 'read_at', n.read_at, 'created_at', n.created_at) order by n.created_at desc)
    from (
      select * from public.notifications where user_id = uid
      order by created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100)
    ) n
  ), '[]'::jsonb);
end;
$$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  update public.notifications set read_at = now()
    where user_id = uid and read_at is null and (p_ids is null or id = any (p_ids));
end;
$$;
