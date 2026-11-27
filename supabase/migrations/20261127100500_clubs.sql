-- FitTown 2.0 – Fitness-Clubs (Gilden): Gründung, Mitgliedschaft, Anfragen, Einladungen, Rollen, Wochenziele,
-- faire Club-Rangliste (Durchschnitt der besten 10 Mitglieder).

create or replace function public._club_role(p_user uuid, p_club uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.club_members where user_id = p_user and club_id = p_club;
$$;

create or replace function public._club_add_member(p_club uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare
  c public.clubs;
  admin_id uuid;
begin
  select * into c from public.clubs where id = p_club for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.club_members where user_id = p_user) then
    raise exception 'already_in_club';
  end if;
  if (select count(*) from public.club_members where club_id = p_club) >= public._cfg_num('club_max_members', 30) then
    raise exception 'club_full';
  end if;
  insert into public.club_members (user_id, club_id, role) values (p_user, p_club, p_role);
  update public.club_join_requests set status = 'cancelled', responded_at = now() where user_id = p_user and status = 'pending';
  for admin_id in select user_id from public.club_members where club_id = p_club and role in ('owner', 'admin') and user_id <> p_user loop
    perform public._notify(admin_id, 'club_joined', jsonb_build_object('club_id', p_club, 'from', public._player_summary(admin_id, p_user), 'text', 'ist dem Club beigetreten.'));
  end loop;
end;
$$;

create or replace function public._club_details(p_viewer uuid, p_club uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  c public.clubs;
  my_role text;
  wk text := public._week_key();
  members int;
  progress int;
begin
  select * into c from public.clubs where id = p_club;
  if not found then
    raise exception 'not_found';
  end if;
  my_role := public._club_role(p_viewer, p_club);
  select count(*) into members from public.club_members where club_id = p_club;
  select coalesce(sum(points), 0) into progress from public.club_member_weekly where club_id = p_club and week_key = wk;
  return jsonb_build_object(
    'club', public._club_summary(p_club),
    'owner_id', c.owner_id,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'player', public._player_summary(p_viewer, m.user_id),
        'role', m.role,
        'joined_at', m.joined_at,
        'weekly_points', coalesce((select w.points from public.club_member_weekly w where w.club_id = p_club and w.user_id = m.user_id and w.week_key = wk), 0)
      ) order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.joined_at)
      from public.club_members m where m.club_id = p_club
    ), '[]'::jsonb),
    'my_role', my_role,
    'pending_requests', case when my_role in ('owner', 'admin') then coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'player', public._player_summary(p_viewer, r.user_id), 'created_at', r.created_at) order by r.created_at)
      from public.club_join_requests r where r.club_id = p_club and r.status = 'pending'
    ), '[]'::jsonb) else '[]'::jsonb end,
    'weekly', jsonb_build_object(
      'week_key', wk,
      'target', 200 * least(members, 10),
      'progress', progress,
      'completed', exists (select 1 from public.club_weekly w where w.club_id = p_club and w.week_key = wk and w.completed_at is not null)
    )
  );
end;
$$;

create or replace function public._clean_logo(p_logo jsonb)
returns jsonb language plpgsql immutable as $$
begin
  if p_logo is null or jsonb_typeof(p_logo) <> 'object'
    or coalesce(p_logo ->> 'icon', '') !~ '^club_[a-z_]{2,20}$'
    or coalesce(p_logo ->> 'color', '') !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'invalid_club';
  end if;
  return jsonb_build_object('icon', p_logo ->> 'icon', 'color', lower(p_logo ->> 'color'));
end;
$$;

create or replace function public.create_club(p_name text, p_tag text, p_logo jsonb, p_description text, p_visibility text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  nm text := trim(coalesce(p_name, ''));
  tg text := upper(trim(coalesce(p_tag, '')));
  cid uuid;
begin
  perform public._rate_limit('create_club', 3, interval '1 hour');
  if char_length(nm) < 3 or char_length(nm) > 24 or tg !~ '^[A-Z0-9]{2,5}$'
    or char_length(coalesce(p_description, '')) > 200 or p_visibility not in ('public', 'private') then
    raise exception 'invalid_club';
  end if;
  if exists (select 1 from public.club_members where user_id = uid) then
    raise exception 'already_in_club';
  end if;
  if exists (select 1 from public.clubs where lower(name) = lower(nm)) then
    raise exception 'club_name_taken';
  end if;
  if exists (select 1 from public.clubs where tag = tg) then
    raise exception 'club_tag_taken';
  end if;
  begin
    insert into public.clubs (name, tag, logo, description, visibility, owner_id)
    values (nm, tg, public._clean_logo(p_logo), coalesce(p_description, ''), p_visibility, uid)
    returning id into cid;
  exception when unique_violation then
    raise exception 'club_name_taken';
  end;
  insert into public.club_members (user_id, club_id, role) values (uid, cid, 'owner');
  update public.player_stats set clubs_founded = clubs_founded + 1 where user_id = uid;
  perform public._grant_title(uid, 'club_founder', 'club');
  return public._club_details(uid, cid);
end;
$$;

create or replace function public.search_clubs(p_query text default '', p_limit int default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  q text := lower(trim(coalesce(p_query, '')));
  esc text := replace(replace(replace(lower(trim(coalesce(p_query, ''))), '\', '\\'), '%', '\%'), '_', '\_');
begin
  perform public._rate_limit('search_clubs', 30, interval '1 minute');
  return coalesce((
    select jsonb_agg(public._club_summary(x.id) order by x.level desc, x.cnt desc, x.name)
    from (
      select c.id, c.level, c.name, (select count(*) from public.club_members m where m.club_id = c.id) as cnt
      from public.clubs c
      where q = '' or lower(c.name) like '%' || esc || '%' escape '\' or lower(c.tag) like esc || '%' escape '\'
      order by c.level desc, c.name
      limit least(greatest(coalesce(p_limit, 20), 1), 50)
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.get_club(p_club uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  return public._club_details(uid, p_club);
end;
$$;

create or replace function public.join_club(p_club uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  c public.clubs;
  admin_id uuid;
  rid uuid;
begin
  perform public._rate_limit('join_club', 10, interval '10 minutes');
  select * into c from public.clubs where id = p_club;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.club_members where user_id = uid) then
    raise exception 'already_in_club';
  end if;
  if public._is_blocked_either(uid, c.owner_id) then
    raise exception 'blocked';
  end if;
  if c.visibility = 'public' then
    perform public._club_add_member(c.id, uid, 'member');
    return jsonb_build_object('status', 'joined');
  end if;
  if exists (select 1 from public.club_join_requests where club_id = c.id and user_id = uid and status = 'pending') then
    raise exception 'request_exists';
  end if;
  insert into public.club_join_requests (club_id, user_id) values (c.id, uid) returning id into rid;
  for admin_id in select user_id from public.club_members where club_id = c.id and role in ('owner', 'admin') loop
    perform public._notify(admin_id, 'club_request', jsonb_build_object('club_id', c.id, 'request_id', rid, 'from', public._player_summary(admin_id, uid), 'text', 'möchte deinem Club beitreten.'));
  end loop;
  return jsonb_build_object('status', 'requested');
end;
$$;

create or replace function public.respond_club_request(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  r public.club_join_requests;
begin
  select * into r from public.club_join_requests where id = p_request and status = 'pending' for update;
  if not found then
    raise exception 'not_found';
  end if;
  if coalesce(public._club_role(uid, r.club_id), '') not in ('owner', 'admin') then
    raise exception 'not_club_admin';
  end if;
  if p_accept then
    update public.club_join_requests set status = 'accepted', responded_at = now() where id = r.id;
    perform public._club_add_member(r.club_id, r.user_id, 'member');
    perform public._notify(r.user_id, 'club_joined', jsonb_build_object('club_id', r.club_id, 'text', 'Deine Beitrittsanfrage wurde angenommen.'));
  else
    update public.club_join_requests set status = 'declined', responded_at = now() where id = r.id;
  end if;
end;
$$;

create or replace function public.invite_to_club(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return public.send_invitation(p_user, 'club', '{}'::jsonb);
end;
$$;

create or replace function public.leave_club()
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  m public.club_members;
begin
  select * into m from public.club_members where user_id = uid;
  if not found then
    raise exception 'not_in_club';
  end if;
  if m.role = 'owner' then
    if (select count(*) from public.club_members where club_id = m.club_id) > 1 then
      raise exception 'owner_must_transfer';
    end if;
    delete from public.clubs where id = m.club_id;
    return;
  end if;
  delete from public.club_members where user_id = uid;
end;
$$;

create or replace function public.kick_club_member(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  me_m public.club_members;
  t public.club_members;
begin
  select * into me_m from public.club_members where user_id = uid;
  select * into t from public.club_members where user_id = p_user;
  if me_m.user_id is null or t.user_id is null or me_m.club_id <> t.club_id then
    raise exception 'not_club_admin';
  end if;
  if p_user = uid then
    raise exception 'self_action';
  end if;
  if not (me_m.role = 'owner' or (me_m.role = 'admin' and t.role = 'member')) then
    raise exception 'not_club_admin';
  end if;
  delete from public.club_members where user_id = p_user;
  perform public._notify(p_user, 'system', jsonb_build_object('club_id', t.club_id, 'text', 'Du wurdest aus dem Club entfernt.'));
end;
$$;

create or replace function public.set_club_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  me_m public.club_members;
  t public.club_members;
begin
  if p_role not in ('admin', 'member') then
    raise exception 'implausible';
  end if;
  select * into me_m from public.club_members where user_id = uid;
  select * into t from public.club_members where user_id = p_user;
  if me_m.user_id is null or me_m.role <> 'owner' or t.user_id is null or t.club_id <> me_m.club_id or p_user = uid then
    raise exception 'not_club_admin';
  end if;
  update public.club_members set role = p_role where user_id = p_user;
end;
$$;

create or replace function public.transfer_club_ownership(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  me_m public.club_members;
  t public.club_members;
begin
  select * into me_m from public.club_members where user_id = uid;
  select * into t from public.club_members where user_id = p_user;
  if me_m.user_id is null or me_m.role <> 'owner' or t.user_id is null or t.club_id <> me_m.club_id or p_user = uid then
    raise exception 'not_club_admin';
  end if;
  update public.club_members set role = 'admin' where user_id = uid;
  update public.club_members set role = 'owner' where user_id = p_user;
  update public.clubs set owner_id = p_user where id = me_m.club_id;
  perform public._notify(p_user, 'system', jsonb_build_object('club_id', me_m.club_id, 'text', 'Du bist jetzt Club-Leitung.'));
end;
$$;

create or replace function public.disband_club()
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  me_m public.club_members;
  member_id uuid;
begin
  select * into me_m from public.club_members where user_id = uid;
  if me_m.user_id is null or me_m.role <> 'owner' then
    raise exception 'not_club_admin';
  end if;
  for member_id in select user_id from public.club_members where club_id = me_m.club_id and user_id <> uid loop
    perform public._notify(member_id, 'system', jsonb_build_object('text', 'Dein Club wurde aufgelöst.'));
  end loop;
  delete from public.clubs where id = me_m.club_id;
end;
$$;

create or replace function public.update_club(p_description text default null, p_logo jsonb default null, p_visibility text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  me_m public.club_members;
begin
  perform public._rate_limit('update_club', 20, interval '10 minutes');
  select * into me_m from public.club_members where user_id = uid;
  if me_m.user_id is null or me_m.role not in ('owner', 'admin') then
    raise exception 'not_club_admin';
  end if;
  if p_description is not null then
    if char_length(p_description) > 200 then
      raise exception 'invalid_club';
    end if;
    update public.clubs set description = p_description where id = me_m.club_id;
  end if;
  if p_logo is not null then
    update public.clubs set logo = public._clean_logo(p_logo) where id = me_m.club_id;
  end if;
  if p_visibility is not null then
    if p_visibility not in ('public', 'private') then
      raise exception 'invalid_club';
    end if;
    update public.clubs set visibility = p_visibility where id = me_m.club_id;
  end if;
  return public._club_details(uid, me_m.club_id);
end;
$$;

create or replace function public.get_club_leaderboard(p_period text default 'week', p_offset int default 0, p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
  off int := greatest(coalesce(p_offset, 0), 0);
  wk text := public._week_key();
  sid int := (public._ensure_season()).id;
  my_club uuid;
  res jsonb;
begin
  perform public._rate_limit('leaderboard', 60, interval '1 minute');
  if p_period not in ('week', 'season', 'alltime') then
    raise exception 'implausible';
  end if;
  select club_id into my_club from public.club_members where user_id = uid;
  with member_points as (
    select m.club_id, m.user_id,
      case p_period
        when 'week' then coalesce((select w.points from public.club_member_weekly w where w.club_id = m.club_id and w.user_id = m.user_id and w.week_key = wk), 0)
        when 'season' then coalesce((select sc.points from public.season_scores sc where sc.season_id = sid and sc.user_id = m.user_id), 0)
        else coalesce((select e.value from public.leaderboard_entries e where e.board = 'season' and e.period_key = 'alltime' and e.user_id = m.user_id), 0)
      end as pts
    from public.club_members m
  ), top10 as (
    select club_id, pts, row_number() over (partition by club_id order by pts desc) as rn from member_points
  ), scores as (
    select club_id, round(avg(pts), 1) as score from top10 where rn <= 10 group by club_id
  ), ranked as (
    select s.club_id, s.score, (rank() over (order by s.score desc))::int as rnk from scores s
  )
  select jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rnk, 'club', public._club_summary(r.club_id), 'score', r.score) order by r.rnk)
      from (select * from ranked order by rnk offset off limit lim) r
    ), '[]'::jsonb),
    'total', (select count(*) from ranked),
    'me', (select jsonb_build_object('rank', r.rnk, 'club', public._club_summary(r.club_id), 'score', r.score) from ranked r where r.club_id = my_club)
  ) into res;
  return res;
end;
$$;
