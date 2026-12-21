-- Draft lottery state for the 2027 offseason (single row, id = 1).
create table if not exists public.lottery_2027 (
  id int primary key default 1,
  odds jsonb not null default '[50,25,15,10]',
  participants jsonb not null default '[]',
  results jsonb not null default '[]',
  spin jsonb,
  applied boolean not null default false,
  updated_at timestamptz default now()
);
insert into public.lottery_2027 (id) values (1) on conflict (id) do nothing;
alter table public.lottery_2027 enable row level security;
drop policy if exists league_all on public.lottery_2027;
create policy league_all on public.lottery_2027 for all using (true) with check (true);
alter publication supabase_realtime add table public.lottery_2027;
