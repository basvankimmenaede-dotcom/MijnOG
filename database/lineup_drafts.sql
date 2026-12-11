-- Concept line-ups stay separate from the official game_lineups table.
create table if not exists public.lineup_drafts (
  id uuid primary key default gen_random_uuid(),
  team_id bigint not null references public.teams(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  field_positions jsonb not null default '{}'::jsonb check (jsonb_typeof(field_positions)='object'),
  special_roles jsonb not null default '{}'::jsonb check (jsonb_typeof(special_roles)='object'),
  batting_order jsonb not null default '[]'::jsonb check (jsonb_typeof(batting_order)='array'),
  substitutes jsonb not null default '[]'::jsonb check (jsonb_typeof(substitutes)='array'),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lineup_drafts_team_updated_idx on public.lineup_drafts(team_id,updated_at desc);
alter table public.lineup_drafts enable row level security;
revoke all on public.lineup_drafts from anon;
grant select,insert,update,delete on public.lineup_drafts to authenticated;
create policy "Coaches and admins read lineup drafts" on public.lineup_drafts for select to authenticated using (public.is_admin() or public.is_team_coach(team_id));
create policy "Coaches and admins create lineup drafts" on public.lineup_drafts for insert to authenticated with check ((public.is_admin() or public.is_team_coach(team_id)) and created_by=(select auth.uid()));
create policy "Coaches and admins update lineup drafts" on public.lineup_drafts for update to authenticated using (public.is_admin() or public.is_team_coach(team_id)) with check (public.is_admin() or public.is_team_coach(team_id));
create policy "Coaches and admins delete lineup drafts" on public.lineup_drafts for delete to authenticated using (public.is_admin() or public.is_team_coach(team_id));
