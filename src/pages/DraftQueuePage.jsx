import React, { useEffect, useMemo, useRef, useState } from 'react';
import useStore from '../store';
import { Page, Card, CardHeader, Button, SearchInput, PosFilter, PlayerAvatar, PosChip, EmptyState, toast } from '../components/ui';
import PinScreen from '../components/PinScreen';
import { hashPin } from '../utils/pinHash';

// Per-manager ordered draft queue. If the clock runs out on this manager's
// pick, the auto-picker walks this list in order and takes the first
// player who is still available (not yet drafted, not somebody's keeper).
//
// Two liveness rules enforced on this page:
//   1. Anyone who is already a keeper OR has already been drafted is
//      completely hidden from the "add to queue" search pool — they're
//      not valid options, period.
//   2. If a player currently sitting in this manager's queue gets
//      drafted or kept elsewhere, they're pruned from the stored queue
//      automatically (the realtime subscription re-hydrates the store,
//      the effect below detects the stale entries, and upserts a cleaned
//      list to Supabase). No manual refresh needed.
export default function DraftQueuePage() {
  const {
    currentUser,
    teams,
    playerDB,
    keepers,
    draftState,
    draftQueues,
    mockDrafts,
    addToQueue,
    removeFromQueue,
    moveInQueue,
    setDraftQueue,
    setManagerPin,
  } = useStore();

  const myRosterId = currentUser?.rosterId;
  const myTeam = teams.find(t => t.rosterId === myRosterId);
  const myQueue = useMemo(
    () => draftQueues?.[myRosterId] || [],
    [draftQueues, myRosterId]
  );

  // PIN gate. Same hash that protects the manager's mock draft board —
  // we deliberately reuse it so a manager has ONE private PIN instead of
  // two. If they've already created the PIN over on Mock Draft, we ask
  // them to enter it; if not, we prompt them to create one (and persist
  // it on the same `mock_drafts` row).
  const myMockBoard = myRosterId ? mockDrafts?.[myRosterId] : null;
  const existingPinHash = myMockBoard?.pinHash || null;
  const [unlocked, setUnlocked] = useState(false);
  const [pinError, setPinError] = useState('');

  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');

  // Anyone already drafted (live picks) or already a keeper is "taken"
  // and must never be a valid queue target. This set drives both the
  // search pool filter and the auto-prune effect below.
  const takenIds = useMemo(() => {
    const s = new Set();
    (draftState?.picks || []).forEach(p => s.add(p.playerId));
    Object.values(keepers || {}).forEach(arr => (arr || []).forEach(id => s.add(id)));
    return s;
  }, [draftState?.picks, keepers]);

  // When a player who was in the queue gets drafted or kept (via any
  // device — this page re-renders off the realtime-hydrated store), the
  // effect drops them from storage so the queue stays a live view of
  // reachable targets. A ref guards against re-firing the same upsert
  // for the same cleaned list, which would thrash Supabase.
  const lastPrunedRef = useRef('');
  useEffect(() => {
    if (!myRosterId || myQueue.length === 0) return;
    const cleaned = myQueue.filter(id => !takenIds.has(id));
    if (cleaned.length === myQueue.length) return; // nothing to prune
    const signature = cleaned.join(',');
    if (lastPrunedRef.current === signature) return;
    lastPrunedRef.current = signature;
    setDraftQueue(myRosterId, cleaned);
  }, [myQueue, takenIds, myRosterId, setDraftQueue]);

  const queueSet = useMemo(() => new Set(myQueue), [myQueue]);

  // The on-clock "next target" preview: first queue entry still available.
  // This is exactly what autoPickBPA would pick right now if the manager
  // timed out (before falling back to raw ADP).
  const nextAutoPick = useMemo(() => {
    for (const pid of myQueue) {
      if (takenIds.has(pid)) continue;
      const p = playerDB?.[pid];
      if (!p || !p.position || p.status === 'Retired') continue;
      return { id: pid, player: p };
    }
    return null;
  }, [myQueue, takenIds, playerDB]);

  // Search pool = every playable player who is (a) not already in this
  // manager's queue, (b) not already a keeper on any roster, and
  // (c) not already drafted. Kept + drafted players are filtered out
  // entirely — they're not valid options so we don't show them as
  // disabled rows either. Sorted by Sleeper ADP.
  const searchResults = useMemo(() => {
    const q = search.toLowerCase().trim();
    return Object.entries(playerDB || {})
      .filter(([id, p]) =>
        p &&
        p.position &&
        p.status !== 'Retired' &&
        !queueSet.has(id) &&
        !takenIds.has(id)
      )
      .map(([id, p]) => ({
        id,
        name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
        position: p.position,
        team: p.team,
        adp: p.search_rank && p.search_rank < 9999 ? p.search_rank : null,
      }))
      .filter(p => posFilter === 'ALL' || p.position === posFilter)
      .filter(p => !q || p.name.toLowerCase().includes(q) || (p.team || '').toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.adp == null && b.adp == null) return a.name.localeCompare(b.name);
        if (a.adp == null) return 1;
        if (b.adp == null) return -1;
        return a.adp - b.adp;
      })
      .slice(0, 200);
  }, [playerDB, queueSet, search, posFilter, takenIds]);

  const handleAdd = (id) => addToQueue(myRosterId, id);
  const handleRemove = (id) => removeFromQueue(myRosterId, id);
  const handleUp = (i) => moveInQueue(myRosterId, i, i - 1);
  const handleDown = (i) => moveInQueue(myRosterId, i, i + 1);
  const handleClear = () => {
    if (window.confirm('Clear your entire draft queue? This cannot be undone.')) {
      setDraftQueue(myRosterId, []);
    }
  };

  // PIN handlers. Submitting in 'create' mode persists a pin_hash to
  // the manager's mock_drafts row — the same row that gates Mock Draft —
  // so the very next visit to either page just unlocks. Submitting in
  // 'unlock' mode compares against the stored hash.
  const handleCreatePin = async ({ pin, error }) => {
    if (error) { setPinError(error); return; }
    setPinError('');
    const h = await hashPin(pin);
    await setManagerPin(myRosterId, h);
    setUnlocked(true);
  };

  const handleUnlock = async ({ pin, error }) => {
    if (error) { setPinError(error); return; }
    const h = await hashPin(pin);
    if (h !== existingPinHash) { setPinError('Incorrect PIN'); return; }
    setPinError('');
    setUnlocked(true);
  };

  if (!myRosterId) {
    return <Card><EmptyState title="Managers only">Log in as a manager to build your draft queue.</EmptyState></Card>;
  }

  // One PIN per manager, shared with the Mock Draft board.
  if (!unlocked) {
    return (
      <Page title="Draft queue" subtitle="Private to you. Protected by your PIN.">
        <PinScreen
          mode={existingPinHash ? 'unlock' : 'create'}
          onSubmit={existingPinHash ? handleUnlock : handleCreatePin}
          error={pinError}
          title={existingPinHash ? 'Unlock your queue' : 'Create your PIN'}
          description={existingPinHash
            ? 'Use the same PIN as your Mock Draft board.'
            : 'This PIN keeps your queue private. It also unlocks your Mock Draft board.'}
        />
      </Page>
    );
  }

  const nextName = nextAutoPick
    ? nextAutoPick.player.full_name || `${nextAutoPick.player.first_name || ''} ${nextAutoPick.player.last_name || ''}`.trim()
    : null;

  return (
    <Page
      title="Draft queue"
      subtitle="If your clock runs out, you get the first player here who's still available."
      actions={<Button size="sm" variant="ghost" onClick={() => { setUnlocked(false); setPinError(''); }}>Lock</Button>}
    >
      {/* Auto-pick preview */}
      <Card className="flex items-center gap-3 p-4">
        {nextAutoPick ? (
          <>
            <PlayerAvatar playerId={nextAutoPick.id} name={nextName} size={52} className="ring-2 ring-gold" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-gold">Auto-pick right now</div>
              <div className="truncate font-display text-2xl font-extrabold leading-tight text-chalk">{nextName}</div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted"><PosChip pos={nextAutoPick.player.position} className="h-5 text-[10px]" />{nextAutoPick.player.team || 'FA'}</div>
            </div>
          </>
        ) : (
          <div className="text-sm text-muted">
            {myQueue.length === 0 ? 'Your queue is empty, so auto-pick takes the best player by ADP.' : 'Everyone in your queue is gone, so auto-pick takes the best player by ADP.'}
          </div>
        )}
      </Card>

      {/* Queue */}
      <Card>
        <CardHeader title={`${myTeam?.teamName ? 'Your' : 'Your'} queue`} meta={`${myQueue.length} player${myQueue.length === 1 ? '' : 's'}`}>
          {myQueue.length > 0 && <Button size="sm" variant="ghost" onClick={handleClear}>Clear</Button>}
        </CardHeader>
        {myQueue.length === 0 ? (
          <EmptyState title="Nothing queued">Add players below, best first.</EmptyState>
        ) : (
          <div className="divide-y divide-white/[0.05] pb-1">
            {myQueue.map((pid, i) => {
              const p = playerDB?.[pid];
              const name = p ? p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() : `Unknown (${pid})`;
              return (
                <div key={pid} className="flex min-h-[60px] items-center gap-2.5 px-4 py-2">
                  <span className="w-6 shrink-0 text-center font-display text-lg font-black text-gold">{i + 1}</span>
                  <PlayerAvatar playerId={pid} name={name} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-chalk">{name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted"><PosChip pos={p?.position} className="h-5 min-w-[2rem] text-[10px]" />{p?.team || 'FA'}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => handleUp(i)} disabled={i === 0} aria-label={`Move ${name} up`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-muted active:bg-white/[0.12] disabled:opacity-25">▲</button>
                    <button onClick={() => handleDown(i)} disabled={i === myQueue.length - 1} aria-label={`Move ${name} down`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-muted active:bg-white/[0.12] disabled:opacity-25">▼</button>
                    <button onClick={() => handleRemove(pid)} aria-label={`Remove ${name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-lg text-dim hover:text-red-300">×</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Add players */}
      <Card>
        <CardHeader title="Add players" meta={`${searchResults.length} shown`} />
        <div className="space-y-3 px-4 pb-2">
          <SearchInput value={search} onChange={setSearch} />
          <PosFilter value={posFilter} onChange={setPosFilter} />
        </div>
        {searchResults.length === 0 ? (
          <EmptyState title={Object.keys(playerDB || {}).length === 0 ? 'Loading players…' : 'No matches'} />
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {searchResults.map(p => (
              <button key={p.id} onClick={() => { handleAdd(p.id); toast(`Queued ${p.name}`); }} className="flex min-h-[58px] w-full items-center gap-3 px-4 py-2 text-left active:bg-white/[0.06]">
                <span className="w-8 shrink-0 text-right font-display text-sm font-bold text-dim">{p.adp || '–'}</span>
                <PlayerAvatar playerId={p.id} name={p.name} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold text-chalk">{p.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted"><PosChip pos={p.position} className="h-5 min-w-[2rem] text-[10px]" />{p.team || 'FA'}</div>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-xl font-bold text-gold">+</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </Page>
  );
}
