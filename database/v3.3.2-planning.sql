-- Mijn OG 3.3.2: planning and delegated operational rights (additive)
alter table public.events add column if not exists training_series_id uuid;
alter table public.events add column if not exists meet_override boolean not null default false;
create index if not exists events_training_series_idx on public.events(training_series_id,start_at) where training_series_id is not null;
alter table public.team_members add column if not exists og_permissions text[];
alter table public.team_members add column if not exists specialist_only boolean not null default false;
alter table public.team_members add column if not exists specialist_weekdays integer[] not null default '{}';
alter table public.team_members add column if not exists specialist_from date;
alter table public.team_members add column if not exists specialist_until date;
alter table public.team_members add column if not exists specialist_event_ids bigint[] not null default '{}';

create table if not exists public.team_meet_settings (
 team_id bigint primary key references public.teams(id) on delete cascade,
 minutes integer not null check(minutes between 0 and 720),
 first_only boolean not null default true
);
alter table public.team_meet_settings enable row level security;
grant select on public.team_meet_settings to authenticated;
create policy og_meet_read on public.team_meet_settings for select to authenticated using (public.is_admin() or public.mijnog_is_team_member(team_id));

-- Existing coaches retain existing access, delegated rights are separate.
create schema if not exists og_private;
revoke all on schema og_private from public;
grant usage on schema og_private to authenticated, service_role;
create or replace function og_private.member_right(p_member public.team_members,p_right text)
returns boolean language sql stable set search_path='' as $$
 select p_right=any(coalesce((p_member).og_permissions,
 case when (p_member).member_role='coach' then array['training','game','meet','attendance','messages','transport','invallers','volunteers','lineup','stats','player_profiles','swing']::text[]
 when (p_member).member_role='staff' and (p_member).team_function='team_manager' then array['training','game','meet','attendance','messages','transport','invallers','volunteers']::text[] else '{}'::text[] end))
$$;
revoke all on function og_private.member_right(public.team_members,text) from public;
create or replace function og_private.has_right(p_team bigint,p_right text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.is_admin(),false) or exists (
 select 1 from public.team_members m where m.team_id=p_team and m.profile_id=auth.uid()
 and og_private.member_right(m,p_right) and not (m.specialist_only and p_right in ('training','attendance'))
 )
$$;
revoke all on function og_private.has_right(bigint,text) from public;
grant execute on function og_private.has_right(bigint,text) to authenticated,service_role;

create or replace function og_private.specialist_assigned(p_member public.team_members,p_event public.events)
returns boolean language sql stable set search_path='' as $$
 select (p_event).type='training' and (
 (p_event).id=any((p_member).specialist_event_ids) or (
 extract(dow from (p_event).start_at at time zone 'Europe/Amsterdam')::integer=any((p_member).specialist_weekdays)
 and ((p_member).specialist_from is null or ((p_event).start_at at time zone 'Europe/Amsterdam')::date>=(p_member).specialist_from)
 and ((p_member).specialist_until is null or ((p_event).start_at at time zone 'Europe/Amsterdam')::date<=(p_member).specialist_until)))
$$;
revoke all on function og_private.specialist_assigned(public.team_members,public.events) from public;
create or replace function og_private.event_team_right(p_event bigint,p_team bigint,p_right text)
returns boolean language sql stable security definer set search_path='' as $$
 select og_private.has_right(p_team,p_right) or exists(select 1 from public.team_members m join public.events e on e.id=p_event where m.team_id=p_team and m.profile_id=auth.uid() and m.specialist_only and p_right in ('training','attendance') and og_private.member_right(m,p_right) and og_private.specialist_assigned(m,e))
$$;
revoke all on function og_private.event_team_right(bigint,bigint,text) from public;
grant execute on function og_private.event_team_right(bigint,bigint,text) to authenticated;
create or replace function og_private.event_right(p_event bigint,p_right text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (select 1 from public.events e where e.id=p_event
 and og_private.event_team_right(e.id,e.team_id,p_right)
 and not exists(select 1 from public.event_teams t where t.event_id=e.id and not og_private.event_team_right(e.id,t.team_id,p_right)))
$$;
revoke all on function og_private.event_right(bigint,text) from public;
grant execute on function og_private.event_right(bigint,text) to authenticated,service_role;

-- Membership rights are always written by a club administrator.
alter table public.team_members add constraint og_rights_valid check(og_permissions is null or og_permissions <@ array['training','game','meet','attendance','messages','transport','invallers','volunteers','lineup','stats','player_profiles','swing']::text[]);
alter table public.team_members add constraint og_specialist_days_valid check(specialist_weekdays <@ array[0,1,2,3,4,5,6] and (specialist_from is null or specialist_until is null or specialist_from<=specialist_until));

-- Restrictive guards are required as old permissive coach policies must not override explicit permissions.
create policy og_events_delegated_insert on public.events for insert to authenticated with check (created_by=auth.uid() and og_private.has_right(team_id,type));
create policy og_events_guard_insert on public.events as restrictive for insert to authenticated with check (created_by=auth.uid() and og_private.has_right(team_id,type));
create policy og_events_delegated_update on public.events for update to authenticated using (og_private.event_right(id,type)) with check (og_private.event_team_right(id,team_id,type) and og_private.event_right(id,type));
create policy og_events_guard_update on public.events as restrictive for update to authenticated using (og_private.event_right(id,type)) with check (og_private.event_team_right(id,team_id,type) and og_private.event_right(id,type));

-- Specialist changes cannot alter date, team, audience, type, or link scope by moving an assigned event.
create or replace function og_private.guard_specialist_event_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not og_private.has_right(old.team_id,old.type) and og_private.event_team_right(old.id,old.team_id,old.type) then
  if (to_jsonb(new)-array['title','description','location_name','location_address','updated_at']) is distinct from (to_jsonb(old)-array['title','description','location_name','location_address','updated_at']) then raise exception 'Specialist kan alleen trainingsinhoud aanpassen'; end if;
 end if;
 return new;
end $$;
revoke all on function og_private.guard_specialist_event_change() from public;
create trigger og_specialist_event_guard before update on public.events for each row execute function og_private.guard_specialist_event_change();
create or replace function og_private.event_global_right(p_event bigint,p_right text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.events e where e.id=p_event and og_private.has_right(e.team_id,p_right) and not exists(select 1 from public.event_teams t where t.event_id=e.id and not og_private.has_right(t.team_id,p_right)))
$$;
revoke all on function og_private.event_global_right(bigint,text) from public;
grant execute on function og_private.event_global_right(bigint,text) to authenticated;
create policy og_events_delegated_delete on public.events for delete to authenticated using (og_private.event_global_right(id,type));
create policy og_events_guard_delete on public.events as restrictive for delete to authenticated using (og_private.event_global_right(id,type));
-- Prevent adding or removing linked teams or guests unless permitted on the entire event.
create policy og_links_delegated_insert on public.event_teams for insert to authenticated with check (og_private.has_right(team_id,(select e.type from public.events e where e.id=event_id)) and og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_links_guard_insert on public.event_teams as restrictive for insert to authenticated with check (og_private.has_right(team_id,(select e.type from public.events e where e.id=event_id)) and og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_links_delegated_delete on public.event_teams for delete to authenticated using (og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_links_guard_delete on public.event_teams as restrictive for delete to authenticated using (og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_guests_delegated_insert on public.event_participants for insert to authenticated with check (added_by=auth.uid() and og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_guests_guard_insert on public.event_participants as restrictive for insert to authenticated with check (added_by=auth.uid() and og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_guests_delegated_delete on public.event_participants for delete to authenticated using (og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_guests_guard_delete on public.event_participants as restrictive for delete to authenticated using (og_private.event_global_right(event_id,(select e.type from public.events e where e.id=event_id)));

-- Membership/guest checks apply to self attendance; management is limited to the assigned team or session.
create or replace function og_private.attendance_subject(p_event bigint,p_profile uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.event_participants where event_id=p_event and profile_id=p_profile)
 or exists(select 1 from public.events e join public.team_members m on (m.team_id=e.team_id or exists(select 1 from public.event_teams et where et.event_id=e.id and et.team_id=m.team_id)) where e.id=p_event and m.profile_id=p_profile and ((e.audience_mode='all' and m.member_role='player') or (m.specialist_only and og_private.specialist_assigned(m,e)) or (m.member_role in ('staff','coach') and not m.specialist_only)))
$$;
revoke all on function og_private.attendance_subject(bigint,uuid) from public;
grant execute on function og_private.attendance_subject(bigint,uuid) to authenticated;
create or replace function og_private.self_attendance(p_event bigint,p_profile uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_profile=auth.uid() and og_private.attendance_subject(p_event,p_profile) and exists(select 1 from public.events e where e.id=p_event and e.status<>'cancelled' and coalesce(e.end_at,e.start_at)>now())
$$;
revoke all on function og_private.self_attendance(bigint,uuid) from public;
grant execute on function og_private.self_attendance(bigint,uuid) to authenticated;
create policy og_attendance_read on public.attendance for select to authenticated using (og_private.event_right(event_id,'attendance'));
create policy og_attendance_guard_read on public.attendance as restrictive for select to authenticated using (profile_id=auth.uid() or og_private.event_right(event_id,'attendance'));
create policy og_attendance_insert on public.attendance for insert to authenticated with check (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id));
create policy og_attendance_guard_insert on public.attendance as restrictive for insert to authenticated with check (og_private.self_attendance(event_id,profile_id) or og_private.event_right(event_id,'attendance'));
create policy og_attendance_update on public.attendance for update to authenticated using (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id)) with check (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id));
create policy og_attendance_guard_update on public.attendance as restrictive for update to authenticated using (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id)) with check (og_private.event_right(event_id,'attendance') or og_private.self_attendance(event_id,profile_id));
create policy og_game_attendance_read on public.game_attendance for select to authenticated using (og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_guard_read on public.game_attendance as restrictive for select to authenticated using (profile_id=auth.uid() or og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_insert on public.game_attendance for insert to authenticated with check (og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_guard_insert on public.game_attendance as restrictive for insert to authenticated with check (profile_id=auth.uid() or og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_update on public.game_attendance for update to authenticated using (og_private.has_right(team_id,'attendance')) with check (og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_guard_update on public.game_attendance as restrictive for update to authenticated using (profile_id=auth.uid() or og_private.has_right(team_id,'attendance')) with check (profile_id=auth.uid() or og_private.has_right(team_id,'attendance'));
create policy og_message_insert on public.team_messages for insert to authenticated with check (og_private.has_right(team_id,'messages') and created_by=auth.uid());
create policy og_message_guard_insert on public.team_messages as restrictive for insert to authenticated with check (og_private.has_right(team_id,'messages') and created_by=auth.uid());
create policy og_message_delete on public.team_messages for delete to authenticated using (og_private.has_right(team_id,'messages'));
create policy og_message_guard_delete on public.team_messages as restrictive for delete to authenticated using (og_private.has_right(team_id,'messages'));
create policy og_transport_update on public.transport_events for update to authenticated using (og_private.has_right(team_id,'transport')) with check (og_private.has_right(team_id,'transport'));
create policy og_transport_guard_update on public.transport_events as restrictive for update to authenticated using (og_private.has_right(team_id,'transport')) with check (og_private.has_right(team_id,'transport'));
create policy og_transport_delete on public.transport_events for delete to authenticated using (og_private.has_right(team_id,'transport'));
create policy og_transport_guard_delete on public.transport_events as restrictive for delete to authenticated using (og_private.has_right(team_id,'transport'));
create or replace function og_private.can_manage_transport(p_key text) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.transport_events e where e.event_key=p_key and og_private.has_right(e.team_id,'transport'))$$;
revoke all on function og_private.can_manage_transport(text) from public;
grant execute on function og_private.can_manage_transport(text) to authenticated;
create or replace function og_private.transport_subject(p_key text,p_profile uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.transport_events e join public.team_members m on m.team_id=e.team_id where e.event_key=p_key and m.profile_id=p_profile and m.member_role='player')$$;
revoke all on function og_private.transport_subject(text,uuid) from public;
grant execute on function og_private.transport_subject(text,uuid) to authenticated;
create policy og_transport_response_manage on public.transport_responses for all to authenticated using (og_private.can_manage_transport(event_key)) with check (og_private.can_manage_transport(event_key) and og_private.transport_subject(event_key,profile_id));

-- Edit the selected occurrence(s) in Amsterdam wall-clock time, preserving IDs.
create or replace function og_private.edit_training_series(p_id bigint,p_scope text,p_patch jsonb,p_cancel boolean default false)
returns integer language plpgsql security definer set search_path='' as $$
declare src public.events%rowtype; target public.events%rowtype; delta integer; n integer:=0; local_day date; new_start timestamp; new_end timestamp; new_meet timestamp;
begin
 if p_scope not in ('one','future','all') then raise exception 'Ongeldige reekskeuze'; end if;
 select * into src from public.events where id=p_id and type='training' for update;
 if not found or not og_private.event_global_right(p_id,'training') then raise exception 'Geen toegang tot deze training'; end if;
 if p_scope<>'one' and src.training_series_id is null then raise exception 'Training heeft geen reeks'; end if;
 if not p_cancel then
   new_start=(p_patch->>'start_at')::timestamptz at time zone 'Europe/Amsterdam';
   new_end=(p_patch->>'end_at')::timestamptz at time zone 'Europe/Amsterdam';
   new_meet=(p_patch->>'meet_at')::timestamptz at time zone 'Europe/Amsterdam';
   if new_start is null or new_end < new_start or new_meet > new_start then raise exception 'Ongeldige tijden'; end if;
   delta=new_start::date-(src.start_at at time zone 'Europe/Amsterdam')::date;
 end if;
 for target in select * from public.events e where e.type='training' and (e.id=p_id or (p_scope<>'one' and e.training_series_id=src.training_series_id and (p_scope='all' or e.start_at>=src.start_at))) order by e.id for update loop
   if not og_private.event_global_right(target.id,'training') then raise exception 'Geen toegang tot alle trainingen'; end if;
   if p_cancel then update public.events set status='cancelled',updated_at=now() where id=target.id;
   else
     local_day=(target.start_at at time zone 'Europe/Amsterdam')::date+delta;
     update public.events set title=coalesce(p_patch->>'title',title),description=p_patch->>'description',location_name=p_patch->>'location_name',location_address=p_patch->>'location_address',
     start_at=(local_day+new_start::time) at time zone 'Europe/Amsterdam',
     end_at=case when new_end is null then null else ((local_day+(new_end::date-new_start::date))+new_end::time) at time zone 'Europe/Amsterdam' end,
     meet_at=case when new_meet is null then null else ((local_day+(new_meet::date-new_start::date))+new_meet::time) at time zone 'Europe/Amsterdam' end,updated_at=now() where id=target.id;
   end if;
   n=n+1;
 end loop;
 return n;
end $$;
revoke all on function og_private.edit_training_series(bigint,text,jsonb,boolean) from public;
grant execute on function og_private.edit_training_series(bigint,text,jsonb,boolean) to authenticated;
create or replace function public.og_edit_training_series(p_id bigint,p_scope text,p_patch jsonb,p_cancel boolean default false)
returns integer language sql security invoker set search_path='' as $$ select og_private.edit_training_series(p_id,p_scope,p_patch,p_cancel) $$;
revoke all on function public.og_edit_training_series(bigint,text,jsonb,boolean) from public,anon;
grant execute on function public.og_edit_training_series(bigint,text,jsonb,boolean) to authenticated;

create or replace function og_private.link_training_series(p_ids bigint[])
returns uuid language plpgsql security definer set search_path='' as $$
declare series uuid:=gen_random_uuid(); e public.events%rowtype; first_team bigint; n integer:=0;
begin
 if cardinality(p_ids)<2 then raise exception 'Kies minimaal twee trainingen'; end if;
 for e in select * from public.events where id=any(p_ids) order by id for update loop
  if e.type<>'training' or e.training_series_id is not null or not og_private.event_global_right(e.id,'training') then raise exception 'Training kan niet gekoppeld worden'; end if;
  first_team=coalesce(first_team,e.team_id);
  if first_team<>e.team_id then raise exception 'Kies trainingen van hetzelfde team'; end if;
  n=n+1;
 end loop;
 if n<>cardinality(p_ids) then raise exception 'Niet alle trainingen gevonden'; end if;
 update public.events set training_series_id=series where id=any(p_ids);
 return series;
end $$;
revoke all on function og_private.link_training_series(bigint[]) from public;
grant execute on function og_private.link_training_series(bigint[]) to authenticated;
create or replace function public.og_link_training_series(p_ids bigint[]) returns uuid language sql security invoker set search_path='' as $$select og_private.link_training_series(p_ids)$$;
revoke all on function public.og_link_training_series(bigint[]) from public,anon;
grant execute on function public.og_link_training_series(bigint[]) to authenticated;

-- Recompute only future scheduled games, using local match day.
create or replace function og_private.refresh_meets(p_team bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(p_team);
 with ranked as (
 select e.id,e.start_at,e.meet_override,s.minutes,s.first_only,row_number() over(partition by (e.start_at at time zone 'Europe/Amsterdam')::date order by e.start_at,e.id) as pos
 from public.events e join public.team_meet_settings s on s.team_id=e.team_id
 where e.team_id=p_team and e.type='game' and e.status in ('scheduled','played')
 ), desired as (select id,case when first_only and pos>1 then null else start_at-make_interval(mins=>minutes) end as meet from ranked where not meet_override and start_at>=now())
 update public.events e set meet_at=d.meet from desired d where e.id=d.id and e.meet_at is distinct from d.meet;
end $$;
revoke all on function og_private.refresh_meets(bigint) from public;
grant execute on function og_private.refresh_meets(bigint) to service_role;
create or replace function public.og_refresh_meets(p_team bigint) returns void language sql security invoker set search_path='' as $$select og_private.refresh_meets(p_team)$$;
revoke all on function public.og_refresh_meets(bigint) from public,anon,authenticated;
grant execute on function public.og_refresh_meets(bigint) to service_role;
create or replace function og_private.set_meets(p_team bigint,p_minutes integer,p_first_only boolean,p_reset boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not og_private.has_right(p_team,'meet') then raise exception 'Geen rechten voor verzameltijden'; end if;
 perform pg_advisory_xact_lock(p_team);
 insert into public.team_meet_settings(team_id,minutes,first_only) values(p_team,p_minutes,p_first_only) on conflict(team_id) do update set minutes=excluded.minutes,first_only=excluded.first_only;
 if p_reset then update public.events set meet_override=false where team_id=p_team and type='game' and start_at>=now() and status='scheduled'; end if;
 perform og_private.refresh_meets(p_team);
end $$;
revoke all on function og_private.set_meets(bigint,integer,boolean,boolean) from public;
grant execute on function og_private.set_meets(bigint,integer,boolean,boolean) to authenticated;
create or replace function public.og_set_meets(p_team bigint,p_minutes integer,p_first_only boolean,p_reset boolean default false)
returns void language sql security invoker set search_path='' as $$select og_private.set_meets(p_team,p_minutes,p_first_only,p_reset)$$;
revoke all on function public.og_set_meets(bigint,integer,boolean,boolean) from public,anon;
grant execute on function public.og_set_meets(bigint,integer,boolean,boolean) to authenticated;

-- Existing manually entered times should never be silently overwritten.
update public.events set meet_override=true where type='game' and meet_at is not null and meet_override=false;

-- Manual event changes can call this explicitly after their transaction.
create or replace function og_private.refresh_meets_authorized(p_team bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not (og_private.has_right(p_team,'meet') or og_private.has_right(p_team,'game')) then raise exception 'Geen rechten'; end if;
 perform og_private.refresh_meets(p_team);
end $$;
revoke all on function og_private.refresh_meets_authorized(bigint) from public;
grant execute on function og_private.refresh_meets_authorized(bigint) to authenticated;
create or replace function public.og_refresh_team_meets(p_team bigint) returns void language sql security invoker set search_path='' as $$select og_private.refresh_meets_authorized(p_team)$$;
revoke all on function public.og_refresh_team_meets(bigint) from public,anon;
grant execute on function public.og_refresh_team_meets(bigint) to authenticated;
create or replace function og_private.rebase_manual_meet() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.type='game' and old.meet_override and new.meet_override and new.start_at is distinct from old.start_at and new.meet_at is not distinct from old.meet_at and old.meet_at is not null then
  new.meet_at=old.meet_at+(new.start_at-old.start_at);
 end if;
 return new;
end $$;
revoke all on function og_private.rebase_manual_meet() from public;
create trigger zz_og_rebase_manual_meet before update of start_at on public.events for each row execute function og_private.rebase_manual_meet();

-- NOTE: the reset option does not change games already played.

insert into public.team_meet_settings(team_id,minutes,first_only)
select t.id,90,true from public.teams t join public.seasons s on s.id=t.season_id where lower(t.name)='dames 1' and s.name like '%2027%' on conflict(team_id) do nothing;

-- Individual FOYS overrides do not edit the official matchup, ID, or time.
create or replace function og_private.set_game_meet(p_id bigint,p_meet timestamptz,p_automatic boolean) returns void language plpgsql security definer set search_path='' as $$
declare e public.events%rowtype;
begin
 select * into e from public.events where id=p_id and type='game' for update;
 if not found or not og_private.event_global_right(p_id,'meet') then raise exception 'Geen rechten voor verzameltijd'; end if;
 if p_meet>e.start_at then raise exception 'Verzameltijd ligt na aanvang'; end if;
 update public.events set meet_override=not p_automatic,meet_at=case when p_automatic then null else p_meet end where id=p_id;
 perform og_private.refresh_meets(e.team_id);
end $$;
revoke all on function og_private.set_game_meet(bigint,timestamptz,boolean) from public;
grant execute on function og_private.set_game_meet(bigint,timestamptz,boolean) to authenticated;
create or replace function public.og_set_game_meet(p_id bigint,p_meet timestamptz,p_automatic boolean) returns void language sql security invoker set search_path='' as $$select og_private.set_game_meet(p_id,p_meet,p_automatic)$$;
revoke all on function public.og_set_game_meet(bigint,timestamptz,boolean) from public,anon;
grant execute on function public.og_set_game_meet(bigint,timestamptz,boolean) to authenticated;
-- Prevent direct game writes from overriding the dedicated gathering permission.
-- Service synchronisation and trusted rule RPCs bypass the invoker-role guard.
create or replace function og_private.guard_game_meet() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if current_user='authenticated' and new.type='game' then
 if tg_op='INSERT' then
  if (new.meet_at is not null or new.meet_override) and not og_private.has_right(new.team_id,'meet') then raise exception 'Geen rechten voor verzameltijd'; end if;
 elsif (new.meet_at,new.meet_override) is distinct from (old.meet_at,old.meet_override) and not og_private.event_global_right(old.id,'meet') then raise exception 'Geen rechten voor verzameltijd';
 end if;
 end if;
 return new;
end $$;
revoke all on function og_private.guard_game_meet() from public;
create trigger og_game_meet_guard before insert or update on public.events for each row execute function og_private.guard_game_meet();

-- Delegated sport data: preserve self-read policies; all changes require team-specific rights.

create policy og_game_lineups_delegate on public.game_lineups for all to authenticated using (og_private.has_right(team_id,'lineup')) with check (og_private.has_right(team_id,'lineup'));
create policy og_game_lineups_guard_insert on public.game_lineups as restrictive for insert to authenticated with check (og_private.has_right(team_id,'lineup'));
create policy og_game_lineups_guard_update on public.game_lineups as restrictive for update to authenticated using (og_private.has_right(team_id,'lineup')) with check (og_private.has_right(team_id,'lineup'));
create policy og_game_lineups_guard_delete on public.game_lineups as restrictive for delete to authenticated using (og_private.has_right(team_id,'lineup')) ;
create policy og_game_lineups_guard_read on public.game_lineups as restrictive for select to authenticated using (og_private.has_right(team_id,'lineup'));

create policy og_lineup_drafts_delegate on public.lineup_drafts for all to authenticated using (og_private.has_right(team_id,'lineup')) with check (og_private.has_right(team_id,'lineup'));
create policy og_lineup_drafts_guard_insert on public.lineup_drafts as restrictive for insert to authenticated with check (og_private.has_right(team_id,'lineup'));
create policy og_lineup_drafts_guard_update on public.lineup_drafts as restrictive for update to authenticated using (og_private.has_right(team_id,'lineup')) with check (og_private.has_right(team_id,'lineup'));
create policy og_lineup_drafts_guard_delete on public.lineup_drafts as restrictive for delete to authenticated using (og_private.has_right(team_id,'lineup')) ;
create policy og_lineup_drafts_guard_read on public.lineup_drafts as restrictive for select to authenticated using (og_private.has_right(team_id,'lineup'));

create policy og_player_game_stats_delegate on public.player_game_stats for all to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_player_game_stats_guard_insert on public.player_game_stats as restrictive for insert to authenticated with check (og_private.has_right(team_id,'stats'));
create policy og_player_game_stats_guard_update on public.player_game_stats as restrictive for update to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_player_game_stats_guard_delete on public.player_game_stats as restrictive for delete to authenticated using (og_private.has_right(team_id,'stats')) ;

create policy og_player_measurements_delegate on public.player_measurements for all to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_player_measurements_guard_insert on public.player_measurements as restrictive for insert to authenticated with check (og_private.has_right(team_id,'stats'));
create policy og_player_measurements_guard_update on public.player_measurements as restrictive for update to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_player_measurements_guard_delete on public.player_measurements as restrictive for delete to authenticated using (og_private.has_right(team_id,'stats')) ;

create policy og_player_pitching_stats_delegate on public.player_pitching_stats for all to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_player_pitching_stats_guard_insert on public.player_pitching_stats as restrictive for insert to authenticated with check (og_private.has_right(team_id,'stats'));
create policy og_player_pitching_stats_guard_update on public.player_pitching_stats as restrictive for update to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_player_pitching_stats_guard_delete on public.player_pitching_stats as restrictive for delete to authenticated using (og_private.has_right(team_id,'stats')) ;

create policy og_game_highlights_delegate on public.game_highlights for all to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_game_highlights_guard_insert on public.game_highlights as restrictive for insert to authenticated with check (og_private.has_right(team_id,'stats'));
create policy og_game_highlights_guard_update on public.game_highlights as restrictive for update to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_game_highlights_guard_delete on public.game_highlights as restrictive for delete to authenticated using (og_private.has_right(team_id,'stats')) ;

create policy og_iscore_game_imports_delegate on public.iscore_game_imports for all to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_iscore_game_imports_guard_insert on public.iscore_game_imports as restrictive for insert to authenticated with check (og_private.has_right(team_id,'stats'));
create policy og_iscore_game_imports_guard_update on public.iscore_game_imports as restrictive for update to authenticated using (og_private.has_right(team_id,'stats')) with check (og_private.has_right(team_id,'stats'));
create policy og_iscore_game_imports_guard_delete on public.iscore_game_imports as restrictive for delete to authenticated using (og_private.has_right(team_id,'stats')) ;

create policy og_competitions_delegate on public.competitions for all to authenticated using (og_private.has_right(team_id,'game')) with check (og_private.has_right(team_id,'game'));
create policy og_competitions_guard_insert on public.competitions as restrictive for insert to authenticated with check (og_private.has_right(team_id,'game'));
create policy og_competitions_guard_update on public.competitions as restrictive for update to authenticated using (og_private.has_right(team_id,'game')) with check (og_private.has_right(team_id,'game'));
create policy og_competitions_guard_delete on public.competitions as restrictive for delete to authenticated using (og_private.has_right(team_id,'game')) ;

create or replace function public.can_manage_player_card(target_player uuid,target_team bigint) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin() or (og_private.has_right(target_team,'player_profiles') and exists(select 1 from public.team_members m where m.team_id=target_team and m.profile_id=target_player and m.member_role='player'))
$$;
create policy og_player_notes_read on public.player_coach_notes as restrictive for select to authenticated using (og_private.has_right(team_id,'player_profiles'));
create policy og_player_notes_delegate on public.player_coach_notes for all to authenticated using (og_private.has_right(team_id,'player_profiles')) with check (og_private.has_right(team_id,'player_profiles') and created_by=auth.uid());
create policy og_player_notes_guard on public.player_coach_notes as restrictive for insert to authenticated with check (og_private.has_right(team_id,'player_profiles') and created_by=auth.uid());
create policy og_coaching_items_delegate on public.player_coaching_items for all to authenticated using (og_private.has_right(team_id,'player_profiles')) with check (og_private.has_right(team_id,'player_profiles'));
create policy og_coaching_items_guard_read on public.player_coaching_items as restrictive for select to authenticated using (profile_id=auth.uid() or og_private.has_right(team_id,'player_profiles'));
create policy og_coaching_items_guard_insert on public.player_coaching_items as restrictive for insert to authenticated with check (og_private.has_right(team_id,'player_profiles') and created_by=auth.uid());
create policy og_coaching_items_guard_update on public.player_coaching_items as restrictive for update to authenticated using (og_private.has_right(team_id,'player_profiles')) with check (og_private.has_right(team_id,'player_profiles'));
-- Existing dedicated Swing Analyzer permissions still apply, PLUS scoped team permission.
create policy og_swing_guard_read on public.swing_analyses as restrictive for select to authenticated using (public.is_swing_analyzer_admin() or og_private.has_right(team_id,'swing'));
create policy og_swing_guard_insert on public.swing_analyses as restrictive for insert to authenticated with check (public.is_swing_analyzer_admin() or og_private.has_right(team_id,'swing'));
create policy og_swing_guard_update on public.swing_analyses as restrictive for update to authenticated using (public.is_swing_analyzer_admin() or og_private.has_right(team_id,'swing')) with check (public.is_swing_analyzer_admin() or og_private.has_right(team_id,'swing'));
-- Team tasks: admins retain club-wide tasks; delegations can only manage their own team's tasks.
create policy og_task_delegate on public.member_task_invitations for all to authenticated using (team_id is not null and og_private.has_right(team_id,'volunteers')) with check (team_id is not null and og_private.has_right(team_id,'volunteers') and invited_by=auth.uid());
create or replace function public.can_manage_player_request(check_request_id bigint) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.player_requests p where p.id=check_request_id and og_private.has_right(p.requesting_team_id,'invallers'))$$;
create or replace function public.can_review_player_request(check_request_id bigint) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.player_requests p where p.id=check_request_id and og_private.has_right(p.target_team_id,'invallers'))$$;
create policy og_request_insert on public.player_requests for insert to authenticated with check (created_by=auth.uid() and og_private.has_right(requesting_team_id,'invallers'));
create policy og_request_guard_insert on public.player_requests as restrictive for insert to authenticated with check (created_by=auth.uid() and og_private.has_right(requesting_team_id,'invallers'));
create policy og_request_guard_update on public.player_requests as restrictive for update to authenticated using (og_private.has_right(requesting_team_id,'invallers')) with check (og_private.has_right(requesting_team_id,'invallers'));
create policy og_candidate_review on public.player_request_candidates for select to authenticated using (public.can_review_player_request(request_id));

CREATE OR REPLACE FUNCTION public.confirm_player_request_candidate(candidate_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  candidate public.player_request_candidates%rowtype;
  request_row public.player_requests%rowtype;
  confirmed_count integer;
begin
  select *
  into candidate
  from public.player_request_candidates
  where id = candidate_id;

  if candidate.id is null then
    raise exception 'Uitnodiging niet gevonden';
  end if;

  select *
  into request_row
  from public.player_requests
  where id = candidate.request_id;

  if request_row.id is null or not (
    public.is_admin()
    or og_private.has_right(request_row.requesting_team_id,'invallers')
    or og_private.has_right(request_row.target_team_id,'invallers')
  ) then
    raise exception 'Geen rechten';
  end if;

  if candidate.response not in ('invited', 'available') then
    raise exception
      'Deze speelster kan niet vanuit deze status worden bevestigd';
  end if;

  update public.player_request_candidates
  set
    response = 'confirmed',
    responded_at = now()
  where id = candidate_id;

  select count(*)
  into confirmed_count
  from public.player_request_candidates
  where request_id = request_row.id
    and response = 'confirmed';

  if confirmed_count >= request_row.slots_needed then
    update public.player_requests
    set
      status = 'filled',
      updated_at = now()
    where id = request_row.id;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.create_player_request(p_requesting_team_id bigint, p_target_team_id bigint, p_event_key text, p_event_title text, p_event_start timestamp with time zone, p_event_end timestamp with time zone, p_event_meet_at timestamp with time zone, p_event_location text, p_event_address text, p_position text, p_slots_needed integer, p_note text)
 RETURNS player_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  created_request public.player_requests%rowtype;
begin
  if not (
    public.is_admin()
    or og_private.has_right(p_requesting_team_id,'invallers')
  ) then
    raise exception
      'Je mag alleen namens een eigen coachteam een verzoek maken';
  end if;

  if p_requesting_team_id = p_target_team_id then
    raise exception 'Kies een ander team';
  end if;

  if not exists (
    select 1
    from public.teams
    where id = p_target_team_id
      and is_active = true
  ) then
    raise exception
      'Ontvangend team bestaat niet of is niet actief';
  end if;

  insert into public.player_requests (
    requesting_team_id,
    target_team_id,
    event_key,
    event_title,
    event_start,
    event_end,
    event_meet_at,
    event_location,
    event_address,
    position,
    slots_needed,
    note,
    created_by
  )
  values (
    p_requesting_team_id,
    p_target_team_id,
    p_event_key,
    p_event_title,
    p_event_start,
    p_event_end,
    p_event_meet_at,
    nullif(trim(p_event_location), ''),
    nullif(trim(p_event_address), ''),
    nullif(trim(p_position), ''),
    greatest(1, least(9, p_slots_needed)),
    nullif(trim(p_note), ''),
    auth.uid()
  )
  returning * into created_request;

  return created_request;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.create_player_request(p_requesting_team_id bigint, p_target_team_id bigint, p_event_key text, p_event_title text, p_event_start timestamp with time zone, p_position text, p_slots_needed integer, p_note text)
 RETURNS player_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  new_request public.player_requests;
begin

  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  -- Alleen admin of coach van het vragende team.
  if not (
    public.is_admin()
    or og_private.has_right(p_requesting_team_id,'invallers')
  ) then
    raise exception 'Je bent geen coach van het vragende team';
  end if;

  if p_requesting_team_id = p_target_team_id then
    raise exception 'Kies een ander team voor het invallerverzoek';
  end if;

  if p_position is null or trim(p_position) = '' then
    raise exception 'Geef een positie of rol op';
  end if;

  if coalesce(p_slots_needed, 0) < 1 then
    raise exception 'Aantal benodigde speelsters moet minimaal 1 zijn';
  end if;

  insert into public.player_requests (
    requesting_team_id,
    target_team_id,
    event_key,
    event_title,
    event_start,
    position,
    slots_needed,
    note,
    created_by,
    status,
    created_at,
    updated_at
  )
  values (
    p_requesting_team_id,
    p_target_team_id,
    p_event_key,
    p_event_title,
    p_event_start,
    trim(p_position),
    p_slots_needed,
    nullif(trim(p_note), ''),
    auth.uid(),
    'open',
    now(),
    now()
  )
  returning *
  into new_request;

  return new_request;

end;
$function$
;

-- Only known future imported games with the default 90-minute collection are initialized as automatic.
update public.events e set meet_override=false
from public.team_meet_settings s where s.team_id=e.team_id and e.type='game' and e.external_source='foys' and e.start_at>=now() and (e.meet_at is null or e.meet_at=e.start_at-make_interval(mins=>s.minutes));
-- Atomic repeated-training creation. All events and guest/team links succeed or fail together.
create or replace function public.og_create_training_series(p_rows jsonb,p_team_ids bigint[],p_guests uuid[])
returns integer language plpgsql security invoker set search_path='' as $$
declare item jsonb; e_id bigint; new_series uuid:=gen_random_uuid(); n integer:=0;
begin
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 2 and 53 or cardinality(p_team_ids)<1 then raise exception 'Ongeldige trainingsreeks'; end if;
 if exists(select 1 from unnest(p_team_ids) as t(team_id) where not og_private.has_right(t.team_id,'training')) then raise exception 'Geen rechten voor alle teams'; end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  insert into public.events(team_id,type,title,description,start_at,end_at,meet_at,location_name,location_address,created_by,audience_mode,status,training_series_id)
  values(p_team_ids[1],'training',coalesce(nullif(item->>'title',''),'Training'),item->>'description',(item->>'start_at')::timestamptz,(item->>'end_at')::timestamptz,(item->>'meet_at')::timestamptz,item->>'location_name',item->>'location_address',auth.uid(),coalesce(item->>'audience_mode','all'),'scheduled',new_series) returning id into e_id;
  insert into public.event_teams(event_id,team_id) select e_id,team_id from unnest(p_team_ids) as t(team_id);
  insert into public.event_participants(event_id,profile_id,added_by) select e_id,guest,auth.uid() from unnest(p_guests) as g(guest);
  n=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.og_create_training_series(jsonb,bigint[],uuid[]) from public,anon;
grant execute on function public.og_create_training_series(jsonb,bigint[],uuid[]) to authenticated;

-- Validate that managed game attendance belongs to the actual fixture, not an arbitrary supplied team.
create or replace function og_private.game_key_team(p_key text,p_team bigint) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.events e where e.type='game' and (e.team_id=p_team or exists(select 1 from public.event_teams et where et.event_id=e.id and et.team_id=p_team)) and
 (p_key='event:'||e.id::text or p_key='foys:'||e.external_uid or p_key='foys:game-'||e.id::text))
$$;
revoke all on function og_private.game_key_team(text,bigint) from public;
grant execute on function og_private.game_key_team(text,bigint) to authenticated;
create policy og_game_attendance_match_guard_insert on public.game_attendance as restrictive for insert to authenticated with check (og_private.game_key_team(event_key,team_id));
create policy og_game_attendance_match_guard_update on public.game_attendance as restrictive for update to authenticated using (og_private.game_key_team(event_key,team_id)) with check (og_private.game_key_team(event_key,team_id));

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

-- Scoped reads for specialists; general team members and explicit guests keep their agenda access.
create or replace function og_private.can_view_event(p_event bigint) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin()
 or exists(select 1 from public.event_participants ep where ep.event_id=p_event and ep.profile_id=auth.uid())
 or exists(select 1 from public.events e join public.team_members m on (m.team_id=e.team_id or exists(select 1 from public.event_teams t where t.event_id=e.id and t.team_id=m.team_id)) where e.id=p_event and m.profile_id=auth.uid() and (not m.specialist_only or og_private.specialist_assigned(m,e) or (e.type='game' and exists(select 1 from unnest(array['game','meet','transport','invallers','lineup','stats']) as x(right_key) where og_private.member_right(m,x.right_key)))))
$$;
revoke all on function og_private.can_view_event(bigint) from public;
grant execute on function og_private.can_view_event(bigint) to authenticated;
create policy og_specialist_event_read_guard on public.events as restrictive for select to authenticated using (og_private.has_right(team_id,type) or og_private.can_view_event(id));
create policy og_player_game_stats_scope_read on public.player_game_stats as restrictive for select to authenticated using(profile_id=auth.uid() or og_private.has_right(team_id,'stats'));
create policy og_player_measurements_scope_read on public.player_measurements as restrictive for select to authenticated using(profile_id=auth.uid() or og_private.has_right(team_id,'stats'));
create policy og_player_pitching_stats_scope_read on public.player_pitching_stats as restrictive for select to authenticated using(profile_id=auth.uid() or og_private.has_right(team_id,'stats'));
create policy og_iscore_game_imports_scope_read on public.iscore_game_imports as restrictive for select to authenticated using(og_private.has_right(team_id,'stats'));
