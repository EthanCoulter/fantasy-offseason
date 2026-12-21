-- ============================================================
-- Fantasy Offseason — 2027 offseason tables
-- Run ONCE in Supabase Dashboard → SQL Editor → New query.
--
-- The app reads and writes <table>_2027 (see src/season.js), so the 2026
-- offseason's keepers, trades, draft log and mock boards stay untouched in
-- the unsuffixed tables as history. Safe to re-run: nothing is dropped.
-- Next year: copy this file, replace 2027 with 2028, bump SEASON.
-- ============================================================

-- Commissioner draft slots (roster_id -> slot 1..12)
create table if not exists public.rankings_2027 (
  roster_id  int primary key,
  rank       int not null,
  updated_at timestamptz default now()
);

-- Per-roster keeper selections
create table if not exists public.keepers_2027 (
  roster_id  int primary key,
  player_ids text[] default '{}',
  updated_at timestamptz default now()
);

-- Keeper slots burned via trades
create table if not exists public.slots_burned_2027 (
  roster_id  int primary key,
  offense    int default 0,
  defense    int default 0,
  updated_at timestamptz default now()
);

-- In-app trades (pick ownership = Sleeper traded_picks + these)
create table if not exists public.trades_2027 (
  id                text primary key,
  from_roster_id    int not null,
  to_roster_id      int not null,
  from_assets       jsonb not null,
  to_assets         jsonb not null,
  status            text default 'pending',
  from_slot_impact  jsonb,
  to_slot_impact    jsonb,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);

-- Mock draft boards (PIN-protected per manager)
create table if not exists public.mock_drafts_2027 (
  roster_id  int primary key,
  pin_hash   text not null,
  picks      jsonb default '[]',
  updated_at timestamptz default now()
);

-- Named saved mock drafts
create table if not exists public.saved_mock_drafts_2027 (
  id          uuid primary key default gen_random_uuid(),
  roster_id   int not null,
  name        text not null,
  picks       jsonb default '[]'::jsonb,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
create index if not exists saved_mock_drafts_2027_roster_idx
  on public.saved_mock_drafts_2027(roster_id);

-- Live draft state (single row, id = 1)
create table if not exists public.draft_state_2027 (
  id                      int primary key default 1,
  is_active               boolean default false,
  is_trial                boolean default false,
  current_pick_start_time timestamptz,
  picks                   jsonb default '[]'::jsonb,
  started_at              timestamptz,
  ended_at                timestamptz,
  updated_at              timestamptz default now(),
  constraint draft_state_2027_singleton check (id = 1)
);
insert into public.draft_state_2027 (id) values (1) on conflict do nothing;

-- Per-manager auto-pick queues
create table if not exists public.draft_queues_2027 (
  roster_id   int primary key,
  player_ids  jsonb default '[]'::jsonb,
  updated_at  timestamptz default now()
);

-- ============================================================
-- Realtime + row-level security (small trusted league → anon allowed)
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array[
    'rankings_2027','keepers_2027','slots_burned_2027','trades_2027',
    'mock_drafts_2027','saved_mock_drafts_2027','draft_state_2027','draft_queues_2027'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (
      select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'league_all'
    ) then
      execute format('create policy "league_all" on public.%I for all using (true) with check (true)', t);
    end if;
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
