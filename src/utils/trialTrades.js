// Trades accepted while a trial draft is running are practice. They're saved
// with the status 'trial' and never written into the real keepers, so they
// count only while that trial lasts.
export const isTrialDraft = draftState => !!(draftState?.isTrial && draftState?.startedAt);

export const acceptNote = draftState => (isTrialDraft(draftState)
  ? 'This is a trial draft, so the trade is practice. It’s undone when the trial is reset, and nothing posts to Discord.'
  : 'Players and picks move right away.');

// Bring each trial trade's status in line with whether its trial is running.
export function settleTrialTrades(trades, draftState) {
  const status = isTrialDraft(draftState) ? 'accepted' : 'cancelled';
  return trades.some(t => t.trial && t.status !== status)
    ? trades.map(t => (t.trial ? { ...t, status } : t))
    : trades;
}

// The saved keepers and burned slots with any running trial trades on top.
export function withTrialTrades(keepers, slotsBurned, trades) {
  const active = trades.filter(t => t.trial && t.status === 'accepted').sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  if (!active.length) return { keepers, slotsBurned };
  const nextKeepers = { ...keepers };
  const nextBurned = { ...slotsBurned };
  const move = (assets, from, to) => assets.filter(a => a.type === 'player').forEach(p => {
    nextKeepers[from] = (nextKeepers[from] || []).filter(id => id !== p.id);
    nextKeepers[to] = [...(nextKeepers[to] || []).filter(id => id !== p.id), p.id];
  });
  const burn = (rosterId, impact) => {
    const cur = nextBurned[rosterId] || { offense: 0, defense: 0 };
    nextBurned[rosterId] = { offense: cur.offense + (impact?.offenseBurned || 0), defense: cur.defense + (impact?.defenseBurned || 0) };
  };
  active.forEach(t => {
    move(t.fromAssets, t.fromRosterId, t.toRosterId);
    move(t.toAssets, t.toRosterId, t.fromRosterId);
    burn(t.fromRosterId, t.fromSlotImpact);
    burn(t.toRosterId, t.toSlotImpact);
  });
  return { keepers: nextKeepers, slotsBurned: nextBurned };
}
