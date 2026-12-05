-- Run once, only in the MijnOG Supabase project's SQL Editor.
-- No existing MijnOG or iScore tables are modified.
begin;
create table if not exists public.boxscore_schedules (
  competition text primary key check (competition ~ '^sb20[0-9]{2}$'),
  payload jsonb not null,
  refreshed_at timestamptz not null default now()
);
create table if not exists public.boxscore_games (
  competition text not null references public.boxscore_schedules(competition),
  game_id bigint not null check (game_id > 0),
  game_date text,
  phase text,
  home_team text,
  away_team text,
  home_runs integer,
  away_runs integer,
  player_ids bigint[] not null default '{}',
  players jsonb not null,
  event_count integer not null check (event_count >= 0),
  pitch_count integer not null check (pitch_count >= 0),
  raw jsonb not null,
  imported_at timestamptz not null default now(),
  primary key (competition, game_id)
);
create index if not exists boxscore_game_player_ids_idx on public.boxscore_games using gin(player_ids);
create table if not exists public.boxscore_fetch_gate (
  id integer primary key check (id = 1),
  next_allowed_at timestamptz not null default '2000-01-01'::timestamptz
);
insert into public.boxscore_fetch_gate(id) values (1) on conflict do nothing;
alter table public.boxscore_schedules enable row level security;
alter table public.boxscore_games enable row level security;
alter table public.boxscore_fetch_gate enable row level security;
revoke all on public.boxscore_schedules, public.boxscore_games, public.boxscore_fetch_gate from public, anon, authenticated;
grant select, insert, update on public.boxscore_schedules, public.boxscore_games to service_role;
grant select, update on public.boxscore_fetch_gate to service_role;

create or replace function public.boxscore_claim_fetch()
returns boolean language plpgsql security invoker
set search_path = ''
as $$
begin
  update public.boxscore_fetch_gate
     set next_allowed_at = clock_timestamp() + interval '5 seconds'
   where id = 1 and next_allowed_at <= clock_timestamp();
  return found;
end;
$$;
revoke all on function public.boxscore_claim_fetch() from public, anon, authenticated;
grant execute on function public.boxscore_claim_fetch() to service_role;
notify pgrst, 'reload schema';
commit;
