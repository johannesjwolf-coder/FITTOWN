-- FitTown 2.0 – Welt-Instanzen (Räume) und Realtime-Autorisierung.
-- Spieler derselben Instanz sehen sich. Kanäle: room:<room_id> (Presence, Emotes, Aktivitäten) und
-- room:<room_id>:<map> (Positionen). Zugriff nur für Mitglieder des Raums (RLS auf realtime.messages).

create or replace function public._room_active_count(p_room uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.room_members where room_id = p_room and last_seen > now() - interval '45 seconds';
$$;

create or replace function public._room_json(p_room uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('room_id', r.id, 'instance_no', r.instance_no, 'capacity', r.capacity, 'members', public._room_active_count(r.id))
  from public.game_rooms r where r.id = p_room;
$$;

create or replace function public.join_world(p_friend uuid default null, p_room uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  cap int := public._cfg_num('room_capacity', 20)::int;
  target uuid;
  friend_room uuid;
  cur uuid;
  next_no int;
begin
  perform public._rate_limit('join_world', 30, interval '1 minute');
  -- Serialisieren, damit Räume nicht überfüllt werden.
  perform pg_advisory_xact_lock(hashtext('fittown_join_world'));
  -- Aufräumen: sehr alte Mitgliedschaften entfernen, leere alte Räume löschen.
  delete from public.room_members where last_seen < now() - interval '10 minutes';
  delete from public.game_rooms r
    where r.created_at < now() - interval '10 minutes'
      and not exists (select 1 from public.room_members m where m.room_id = r.id);

  if p_friend is not null then
    if not public._are_friends(uid, p_friend) or public._is_blocked_either(uid, p_friend) then
      raise exception 'not_friends';
    end if;
    select room_id into friend_room from public.room_members where user_id = p_friend and last_seen > now() - interval '60 seconds';
    if friend_room is not null and (public._room_active_count(friend_room)
        - (case when exists (select 1 from public.room_members where user_id = uid and room_id = friend_room) then 1 else 0 end)) < cap then
      target := friend_room;
    end if;
  elsif p_room is not null then
    if exists (select 1 from public.game_rooms where id = p_room) and (public._room_active_count(p_room)
        - (case when exists (select 1 from public.room_members where user_id = uid and room_id = p_room) then 1 else 0 end)) < cap then
      target := p_room;
    end if;
  end if;

  if target is null then
    -- Aktuellen Raum behalten, falls noch Platz.
    select room_id into cur from public.room_members where user_id = uid;
    if cur is not null and public._room_active_count(cur) <= cap then
      target := cur;
    end if;
  end if;

  if target is null then
    -- Vollsten Raum mit freiem Platz wählen (Spieler sollen sich begegnen).
    select r.id into target
    from public.game_rooms r
    where r.world = 'fittown' and public._room_active_count(r.id) < least(r.capacity, cap)
    order by public._room_active_count(r.id) desc, r.instance_no asc
    limit 1;
  end if;

  if target is null then
    select coalesce(max(instance_no), 0) + 1 into next_no from public.game_rooms where world = 'fittown';
    insert into public.game_rooms (world, instance_no, capacity) values ('fittown', next_no, cap) returning id into target;
  end if;

  insert into public.room_members (user_id, room_id, joined_at, last_seen)
  values (uid, target, now(), now())
  on conflict (user_id) do update
    set room_id = excluded.room_id,
        joined_at = case when public.room_members.room_id = excluded.room_id then public.room_members.joined_at else now() end,
        last_seen = now();
  update public.profiles set last_seen_at = now() where id = uid;
  return public._room_json(target);
end;
$$;

create or replace function public.world_heartbeat(p_room uuid, p_map text, p_status text, p_activity text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  m public.room_members;
  delta numeric;
begin
  perform public._rate_limit('world_heartbeat', 20, interval '1 minute');
  select * into m from public.room_members where user_id = uid and room_id = p_room for update;
  if not found then
    return jsonb_build_object('ok', false, 'members', 0);
  end if;
  if p_map not in ('town', 'home', 'gym', 'market', 'park') then
    raise exception 'implausible';
  end if;
  if p_status not in ('online', 'gym', 'jogging', 'home', 'busy', 'invisible') then
    raise exception 'implausible';
  end if;
  delta := least(greatest(extract(epoch from (now() - m.last_seen)), 0), 60);
  update public.room_members
    set map = p_map, status = p_status, activity = left(p_activity, 40), last_seen = now()
    where user_id = uid;
  update public.profiles
    set last_seen_at = now(),
        play_seconds = play_seconds + delta::bigint,
        status = case when status = 'invisible' then status else p_status end
    where id = uid;
  return jsonb_build_object('ok', true, 'members', public._room_active_count(p_room));
end;
$$;

create or replace function public.leave_world()
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._uid();
begin
  delete from public.room_members where user_id = uid;
end;
$$;

-- ───────────────────────────── Realtime-Autorisierung ─────────────────────────────
-- Gilt für private Kanäle (supabase-js: channel(topic, { config: { private: true } })).
-- Erlaubt: room:<eigener room_id> und room:<eigener room_id>:<map>, Erweiterungen broadcast & presence.

create policy fittown_room_members_read on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and exists (
      select 1 from public.room_members m
      where m.user_id = (select auth.uid())
        and (realtime.topic() = 'room:' || m.room_id::text or realtime.topic() like 'room:' || m.room_id::text || ':%')
    )
  );

create policy fittown_room_members_write on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and exists (
      select 1 from public.room_members m
      where m.user_id = (select auth.uid())
        and (realtime.topic() = 'room:' || m.room_id::text or realtime.topic() like 'room:' || m.room_id::text || ':%')
    )
  );
