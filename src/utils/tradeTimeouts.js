// Trade timeouts: each manager can stop the pick clock a couple of times per
// draft to work out a trade. State lives in draftState.timeouts:
//   { left: { [rosterId]: n }, pause: { byRoster, startedAt, durationSec } | null }
// It is null until supabase_draft_timeouts_2027.sql has been run, which hides
// the feature instead of breaking draft saves.
export const TRADE_TIMEOUTS_PER_TEAM = 2;
export const TRADE_TIMEOUT_SECONDS = 180;

export const EMPTY_TIMEOUTS = { left: {}, pause: null };

// A team with no entry hasn't used any yet.
export function timeoutsLeft(draftState, rosterId) {
  if (!draftState?.timeouts) return 0;
  return draftState.timeouts.left?.[rosterId] ?? TRADE_TIMEOUTS_PER_TEAM;
}

const pauseEnd = pause => pause.startedAt + pause.durationSec * 1000;

export function pauseMsLeft(draftState, now) {
  const pause = draftState?.timeouts?.pause;
  return pause ? Math.max(0, pauseEnd(pause) - now) : 0;
}

// How much of the current pick's clock a timeout has covered so far. Counting
// only the overlap keeps the clock right if it's reset during a timeout.
export function pausedMs(draftState, now) {
  const pause = draftState?.timeouts?.pause;
  const start = draftState?.currentPickStartTime;
  if (!pause || !start) return 0;
  return Math.max(0, Math.min(now, pauseEnd(pause)) - Math.max(start, pause.startedAt));
}

export function hasPendingOffer(trades, rosterId) {
  return (trades || []).some(t => t.status === 'pending' && (t.fromRosterId === rosterId || t.toRosterId === rosterId));
}
