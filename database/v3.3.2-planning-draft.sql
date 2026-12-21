-- DRAFT ONLY. Remove the guard only after full review and staging tests.
do $$ begin raise exception 'Draft migration: not ready for deployment'; end $$;
-- Mijn OG 3.3.2: planning and delegated operational rights (additive)
alter table public.events add column if not exists training_series_id uuid;
alter table public.events add column if not exists meet_override boolean not null default false;
create index if not exists events_training_series_idx on public.events(training_series_id,start_at) where training_series_id is not null;
alter table public.team_members add column if not exists og_permissions text[];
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
create or replace function og_private.has_right(p_team bigint,p_right text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.is_admin(),false) or exists (
 select 1 from public.team_members m where m.team_id=p_team and m.profile_id=auth.uid()
 and (m.member_role='coach' or p_right=any(coalesce(m.og_permissions,
 case when m.member_role='staff' and m.team_function='team_manager' then array['training','game','meet','attendance','messages','transport']::text[] else '{}'::text[] end)))
 )
$$;
revoke all on function og_private.has_right(bigint,text) from public;
grant execute on function og_private.has_right(bigint,text) to authenticated,service_role;

create or replace function og_private.event_right(p_event bigint,p_right text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (select 1 from public.events e where e.id=p_event
 and og_private.has_right(e.team_id,p_right)
 and not exists(select 1 from public.event_teams t where t.event_id=e.id and not og_private.has_right(t.team_id,p_right)))
$$;
revoke all on function og_private.event_right(bigint,text) from public;
grant execute on function og_private.event_right(bigint,text) to authenticated,service_role;

-- Narrow delegation: not the global coach role.
create policy og_events_delegated_insert on public.events for insert to authenticated with check (created_by=auth.uid() and og_private.has_right(team_id,type));
create policy og_events_delegated_update on public.events for update to authenticated using (og_private.event_right(id,type)) with check (og_private.has_right(team_id,type) and og_private.event_right(id,type));
create policy og_links_delegated_insert on public.event_teams for insert to authenticated with check (og_private.has_right(team_id,(select e.type from public.events e where e.id=event_id)) and og_private.event_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_links_delegated_delete on public.event_teams for delete to authenticated using (og_private.event_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_guests_delegated_insert on public.event_participants for insert to authenticated with check (added_by=auth.uid() and og_private.event_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_guests_delegated_delete on public.event_participants for delete to authenticated using (og_private.event_right(event_id,(select e.type from public.events e where e.id=event_id)));
create policy og_attendance_read on public.attendance for select to authenticated using (og_private.event_right(event_id,'attendance'));
create policy og_attendance_insert on public.attendance for insert to authenticated with check (og_private.event_right(event_id,'attendance'));
create policy og_attendance_update on public.attendance for update to authenticated using (og_private.event_right(event_id,'attendance')) with check (og_private.event_right(event_id,'attendance'));
create policy og_game_attendance_read on public.game_attendance for select to authenticated using (og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_insert on public.game_attendance for insert to authenticated with check (og_private.has_right(team_id,'attendance'));
create policy og_game_attendance_update on public.game_attendance for update to authenticated using (og_private.has_right(team_id,'attendance')) with check (og_private.has_right(team_id,'attendance'));
create policy og_message_insert on public.team_messages for insert to authenticated with check (og_private.has_right(team_id,'messages'));
create policy og_message_delete on public.team_messages for delete to authenticated using (og_private.has_right(team_id,'messages'));
create policy og_transport_update on public.transport_events for update to authenticated using (og_private.has_right(team_id,'transport')) with check (og_private.has_right(team_id,'transport'));
create policy og_transport_delete on public.transport_events for delete to authenticated using (og_private.has_right(team_id,'transport'));

-- Edit the selected occurrence(s) in Amsterdam wall-clock time, preserving IDs.
create or replace function og_private.edit_training_series(p_id bigint,p_scope text,p_patch jsonb,p_cancel boolean default false)
returns integer language plpgsql security definer set search_path='' as $$
declare src public.events%rowtype; target public.events%rowtype; delta integer; n integer:=0; local_day date; new_start timestamp; new_end timestamp; new_meet timestamp;
begin
 if p_scope not in ('one','future','all') then raise exception 'Ongeldige reekskeuze'; end if;
 select * into src from public.events where id=p_id and type='training' for update;
 if not found or not og_private.event_right(p_id,'training') then raise exception 'Geen toegang tot deze training'; end if;
 if p_scope<>'one' and src.training_series_id is null then raise exception 'Training heeft geen reeks'; end if;
 if not p_cancel then
   new_start=(p_patch->>'start_at')::timestamptz at time zone 'Europe/Amsterdam';
   new_end=(p_patch->>'end_at')::timestamptz at time zone 'Europe/Amsterdam';
   new_meet=(p_patch->>'meet_at')::timestamptz at time zone 'Europe/Amsterdam';
   if new_start is null or new_end < new_start or new_meet > new_start then raise exception 'Ongeldige tijden'; end if;
   delta=new_start::date-(src.start_at at time zone 'Europe/Amsterdam')::date;
 end if;
 for target in select * from public.events e where e.type='training' and (e.id=p_id or (p_scope<>'one' and e.training_series_id=src.training_series_id and (p_scope='all' or e.start_at>=src.start_at))) order by e.id for update loop
   if not og_private.event_right(target.id,'training') then raise exception 'Geen toegang tot alle trainingen'; end if;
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
  if e.type<>'training' or e.training_series_id is not null or not og_private.event_right(e.id,'training') then raise exception 'Training kan niet gekoppeld worden'; end if;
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
 where e.team_id=p_team and e.type='game' and e.status='scheduled' and e.start_at>=now()
 ), desired as (select id,case when first_only and pos>1 then null else start_at-make_interval(mins=>minutes) end as meet from ranked where not meet_override)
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
