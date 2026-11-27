-- FitTown 2.0 – Grundlegende Moderation: Meldungen sichten und bearbeiten (nur Admins aus app_admins).
-- Admins werden manuell eingetragen:  insert into public.app_admins (user_id) values ('<uuid>');

create or replace function public.admin_list_reports(p_status text default 'open', p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
begin
  if not public._is_admin(uid) then
    raise exception 'not_allowed';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id,
      'reporter', case when r.reporter_id is null then null else public._player_summary(uid, r.reporter_id) end,
      'reported', public._player_summary(uid, r.reported_id),
      'reason', r.reason,
      'details', r.details,
      'context', r.context,
      'status', r.status,
      'created_at', r.created_at,
      'reports_against_player', (select count(*) from public.player_reports o where o.reported_id = r.reported_id)
    ) order by r.created_at)
    from (
      select * from public.player_reports
      where p_status is null or status = p_status
      order by created_at limit least(greatest(coalesce(p_limit, 50), 1), 200)
    ) r
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_resolve_report(p_report uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public._me();
  r public.player_reports;
begin
  if not public._is_admin(uid) then
    raise exception 'not_allowed';
  end if;
  if p_action not in ('dismiss', 'warn', 'ban') then
    raise exception 'implausible';
  end if;
  select * into r from public.player_reports where id = p_report for update;
  if not found then
    raise exception 'not_found';
  end if;
  update public.player_reports
    set status = case p_action when 'dismiss' then 'dismissed' when 'warn' then 'warned' else 'banned' end,
        resolved_by = uid, resolved_at = now()
    where id = r.id;
  if p_action = 'warn' then
    perform public._notify(r.reported_id, 'system', jsonb_build_object('text', 'Hinweis der Moderation: Bitte halte dich an die Community-Regeln.'));
  elsif p_action = 'ban' then
    update public.profiles set is_banned = true where id = r.reported_id;
    delete from public.room_members where user_id = r.reported_id;
    -- Gesperrte Spieler verschwinden aus Ranglisten (Filter is_banned) und können keine RPCs mehr nutzen.
  end if;
end;
$$;
