-- Trade timeouts for the live draft: each team can stop the pick clock twice
-- per draft, for 3 minutes each time.
--
-- Run this once in the Supabase SQL editor (safe to run again). Until then the
-- app hides the feature and everything else works as before.
--
-- Shape of the `timeouts` column:
--   { "left":  { "<rosterId>": 1 },   -- only teams that have used one
--     "pause": { "byRoster": 4, "startedAt": <epoch ms>, "durationSec": 180 } or null }

alter table public.draft_state_2027
  add column if not exists timeouts jsonb not null default '{"left":{},"pause":null}'::jsonb;

-- Same save function as before, now also writing `timeouts`. Screens still
-- running the old app don't send it, so keep the current value for them.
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
    timeouts                = coalesce(next->'timeouts', timeouts),
    updated_at              = now(),
    version                 = version + 1
  where id = 1 and version = expected_version
  returning *;
$$;

grant execute on function public.draft_state_cas_2027(bigint, jsonb) to anon, authenticated;
