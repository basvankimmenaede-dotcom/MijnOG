CREATE OR REPLACE FUNCTION mijnog_private.event_attendance_roster(p_event_id bigint, p_preview_profile uuid DEFAULT NULL::uuid)
 RETURNS TABLE(profile_id uuid, first_name text, last_name text, status text, absence_reason text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  viewer uuid := auth.uid();
  actor_admin boolean := false;
  can_manage boolean := false;
  ev public.events%rowtype;
  linked_teams bigint[];
  keys text[];
  invited uuid[];
begin
  if actor is null then raise exception 'Niet ingelogd' using errcode='42501'; end if;
  select exists(select 1 from public.profiles p where p.id=actor and p.role='admin') into actor_admin;
  if p_preview_profile is not null then
    if not actor_admin or not exists(select 1 from public.team_members m where m.profile_id=p_preview_profile and m.member_role='player') then
      raise exception 'Geen toegang tot spelerskijkmodus' using errcode='42501';
    end if;
    viewer := p_preview_profile;
  end if;
  select e.* into ev from public.events e where e.id=p_event_id;
  if not found then raise exception 'Activiteit niet beschikbaar' using errcode='42501'; end if;
  select coalesce(array_agg(distinct t.id),array[]::bigint[]) into linked_teams from (
    select ev.team_id as id where ev.team_id is not null
    union select et.team_id from public.event_teams et where et.event_id=ev.id
  ) t;
  keys := array['event:'||ev.id::text, 'foys:game-'||ev.id::text];
  if ev.external_source='foys' and ev.external_uid is not null then
    keys := array_append(keys,'foys:'||ev.external_uid);
  end if;
  can_manage := p_preview_profile is null and (actor_admin or og_private.event_right(ev.id,'attendance'));
  select coalesce(array_agg(distinct x.id),array[]::uuid[]) into invited from (
    select m.profile_id id from public.team_members m where m.member_role='player' and m.team_id=any(linked_teams) and coalesce(ev.audience_mode,'all')<>'selected'
    union select m.profile_id from public.team_members m
      where m.team_id=any(linked_teams) and m.member_role in ('staff','coach') and not m.specialist_only
      and (coalesce(ev.audience_mode,'all')<>'selected'
        or (ev.type='training' and exists(select 1 from public.attendance a where a.event_id=ev.id and a.profile_id=m.profile_id))
        or (ev.type='game' and exists(select 1 from public.game_attendance g where g.event_key=any(keys) and g.team_id=any(linked_teams) and g.profile_id=m.profile_id)))
    union select m.profile_id from public.team_members m where m.team_id=any(linked_teams) and m.specialist_only and og_private.specialist_assigned(m,ev)
    union select ep.profile_id from public.event_participants ep where ep.event_id=ev.id
    union select c.profile_id from public.player_request_candidates c join public.player_requests r on r.id=c.request_id
      where c.response='confirmed' and r.event_key=any(keys) and r.requesting_team_id=any(linked_teams)
  ) x;
  if not can_manage and not (viewer=any(invited) or (
    coalesce(ev.audience_mode,'all')<>'selected' and exists(
      select 1 from public.team_members m where m.profile_id=viewer and m.team_id=any(linked_teams) and (not m.specialist_only or og_private.specialist_assigned(m,ev))
    )
  )) then raise exception 'Geen toegang tot deze activiteit' using errcode='42501'; end if;
  return query
    select p.id,p.first_name,p.last_name,case when not can_manage and a.status='injured' then 'absent' else a.status end,
      case when can_manage and a.status in ('absent','injured','late','maybe') then nullif(btrim(a.note),'') else null end
    from public.profiles p
    left join lateral (
      select r.status,r.note from (
        select g.status,g.note,g.updated_at,case when g.event_key='event:'||ev.id::text then 0 else 1 end priority
        from public.game_attendance g
        where ev.type='game' and g.event_key=any(keys) and g.team_id=any(linked_teams) and g.profile_id=p.id
        union all
        select a0.status,a0.note,a0.updated_at,0 from public.attendance a0
        where ev.type='training' and a0.event_id=ev.id and a0.profile_id=p.id
      ) r order by r.updated_at desc nulls last,r.priority limit 1
    ) a on true
    where p.id=any(invited)
    order by p.last_name nulls last,p.first_name nulls last,p.id;
end;
$function$
;
-- Transport can only be configured for a real activity linked to the selected team.
create or replace function og_private.transport_event_team(p_key text,p_team bigint)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.events e where
  (e.team_id=p_team or exists(select 1 from public.event_teams t where t.event_id=e.id and t.team_id=p_team))
  and (p_key='event:'||e.id::text or (e.type='game' and (p_key='foys:'||e.external_uid or p_key='foys:game-'||e.id::text))))
$$;
revoke all on function og_private.transport_event_team(text,bigint) from public;
grant execute on function og_private.transport_event_team(text,bigint) to authenticated;
create policy og_transport_event_team_insert on public.transport_events as restrictive for insert to authenticated with check (og_private.transport_event_team(event_key,team_id));
create policy og_transport_event_team_update on public.transport_events as restrictive for update to authenticated with check (og_private.transport_event_team(event_key,team_id));
create or replace function og_private.transport_subject(p_key text,p_profile uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.transport_events e join public.team_members m on m.team_id=e.team_id
 where e.event_key=p_key and m.profile_id=p_profile and m.member_role in ('player','staff','coach') and not m.specialist_only)
$$;

-- Legacy restrictive policies must recognize the new delegated attendance right.
-- The self-RSVP deadline stays enforced for everyone without attendance management.
alter policy "Attendance locked after event insert" on public.attendance
 with check (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id));
alter policy "Attendance locked after event update" on public.attendance
 using (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id))
 with check (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id));
