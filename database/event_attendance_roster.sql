-- Applied to MijnOG. Do not broaden base-table SELECT policies.
create schema if not exists mijnog_private;
revoke all on schema mijnog_private from public, anon;
grant usage on schema mijnog_private to authenticated;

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
  can_manage := p_preview_profile is null and (actor_admin or exists(
    select 1 from public.team_members m where m.profile_id=actor and m.member_role='coach' and m.team_id=any(linked_teams)
  ));
  select coalesce(array_agg(distinct x.id),array[]::uuid[]) into invited from (
    select m.profile_id id from public.team_members m where m.member_role='player' and m.team_id=any(linked_teams) and coalesce(ev.audience_mode,'all')<>'selected'
    union select ep.profile_id from public.event_participants ep where ep.event_id=ev.id
    union select c.profile_id from public.player_request_candidates c join public.player_requests r on r.id=c.request_id
      where c.response='confirmed' and r.event_key=any(keys) and r.requesting_team_id=any(linked_teams)
  ) x;
  if not can_manage and not (viewer=any(invited) or (
    coalesce(ev.audience_mode,'all')<>'selected' and exists(
      select 1 from public.team_members m where m.profile_id=viewer and m.team_id=any(linked_teams)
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
revoke all on function mijnog_private.event_attendance_roster(bigint,uuid) from public, anon;
grant execute on function mijnog_private.event_attendance_roster(bigint,uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.event_attendance_roster(p_event_id bigint, p_preview_profile uuid DEFAULT NULL::uuid)
 RETURNS TABLE(profile_id uuid, first_name text, last_name text, status text, absence_reason text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select * from mijnog_private.event_attendance_roster(p_event_id,p_preview_profile) $function$
;
revoke all on function public.event_attendance_roster(bigint,uuid) from public, anon;
grant execute on function public.event_attendance_roster(bigint,uuid) to authenticated;
