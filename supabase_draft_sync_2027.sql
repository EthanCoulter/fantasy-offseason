-- Live draft sync: versioned, conflict-safe writes to draft_state_2027.
--
-- Every save names the version it was based on. The function only writes
-- when that is still the current version, then bumps it. If two screens
-- save at the same moment (a manager's pick and the draft room's 0:00
-- auto-pick), the second one is refused instead of silently erasing the
-- first; the app reloads the latest state and tries again or reports it.
--
-- Safe to run more than once.

alter table public.draft_state_2027
  add column if not exists version bigint not null default 0;

insert into public.draft_state_2027 (id) values (1) on conflict do nothing;

create or replace function public.draft_state_cas_2027(expected_version bigint, next jsonb)
returns setof public.draft_state_2027
language sql
security invoker
as $$
  update public.draft_state_2027 set
    is_active               = coalesce((next->>'is_active')::boolean, false),
    is_trial                = coalesce((next->>'is_trial')::boolean, false),
    current_pick_start_time = (next->>'current_pick_start_time')::timestamptz,
    picks                   = coalesce(next->'picks', '[]'::jsonb),
    started_at              = (next->>'started_at')::timestamptz,
    ended_at                = (next->>'ended_at')::timestamptz,
    updated_at              = now(),
    version                 = version + 1
  where id = 1 and version = expected_version
  returning *;
$$;

grant execute on function public.draft_state_cas_2027(bigint, jsonb) to anon, authenticated;

-- Make sure realtime sends the full row on every update.
alter table public.draft_state_2027 replica identity full;
