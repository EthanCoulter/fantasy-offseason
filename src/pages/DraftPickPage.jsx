import React, { useEffect, useMemo, useRef, useState } from 'react';
import useStore, { clockSecondsForRound, projectDraftOrder } from '../store';
import { posPill } from '../utils/posColors';
import { Card, Button, Badge, Sheet, Segmented, SearchInput, PosFilter, PlayerAvatar, PosChip, TeamAvatar, EmptyState, toast, formatClock, cx, ask } from '../components/ui';
import { TradeBuilder, TradeCard } from './TradePage';
import { MEME_TIER_STYLES } from '../utils/memePicks';
import { usePodium } from '../utils/podium';

const DRAFT_SOUND_URL = '/draft-pick.mp3';
const SOUND_ROUNDS = new Set([1, 2, 3]);

export default function DraftPickPage() {
  const {
    currentUser, teams, playerDB, keepers, bonusPlayers, draftState, draftOrder, draftQueues,
    makeDraftPick, trades, updateTradeStatus, memePicks,
  } = useStore();

  const { byRoster: places } = usePodium();
  const myRosterId = currentUser?.rosterId;
  const [now, setNow] = useState(Date.now());
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [listMode, setListMode] = useState('all');
  const [tradeOpen, setTradeOpen] = useState(false);
  const audioRef = useRef(null);
  const lastPickIdxRef = useRef(-1);
  // flash: 'big' (5s full-screen slam) → 'small' (inline card)
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const picks = useMemo(() => draftState.picks || [], [draftState.picks]);
  // Walk the projection: teams at the roster cap are auto-skipped.
  const projection = useMemo(
    () => projectDraftOrder(draftOrder, picks, keepers, teams, bonusPlayers),
    [draftOrder, picks, keepers, teams, bonusPlayers]
  );
  const currentSlot = useMemo(() => projection.find(s => s.status === 'pending') || null, [projection]);
  const isOnTheClock = !!currentSlot && currentSlot.currentRosterId === myRosterId;
  const clockSecs = currentSlot ? clockSecondsForRound(currentSlot.round) : 0;
  const elapsed = draftState.currentPickStartTime ? Math.floor((now - draftState.currentPickStartTime) / 1000) : 0;
  const remaining = Math.max(0, clockSecs - elapsed);
  const timerDanger = remaining <= 15;
  const paused = draftState.isActive && !draftState.currentPickStartTime;

  // New pick → sound (rounds 1-3) + slam animation.
  useEffect(() => {
    if (picks.length === 0) { lastPickIdxRef.current = -1; return; }
    const lastIdx = picks.length - 1;
    if (lastIdx <= lastPickIdxRef.current) return;
    const firstLoad = lastPickIdxRef.current === -1 && lastIdx > 0;
    lastPickIdxRef.current = lastIdx;
    const p = picks[lastIdx];
    if (!p) return;
    // Top-3 finishers get a podium medal on every one of their cells —
    // the extra per-pick flash is distracting, so skip both the overlay
    // and the sound for them.
    if (places[p.rosterId]) return;
    const pickerTeam = teams.find(t => t.rosterId === p.rosterId);
    setFlash({
      phase: firstLoad ? 'small' : 'big',
      pickIndex: p.pickIndex, round: p.round, slot: p.slot,
      team: pickerTeam?.teamName || 'Unknown', teamObj: pickerTeam,
      player: p.playerName, playerId: p.playerId, pos: p.position, nflTeam: p.nflTeam,
    });
    if (!firstLoad && audioRef.current && SOUND_ROUNDS.has(p.round)) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  }, [picks, teams, places]);

  const flashBigPickId = flash && flash.phase === 'big' ? flash.pickIndex : null;
  useEffect(() => {
    if (flashBigPickId == null) return;
    const to = setTimeout(() => setFlash(f => (f && f.pickIndex === flashBigPickId ? { ...f, phase: 'small' } : f)), 5000);
    return () => clearTimeout(to);
  }, [flashBigPickId]);
  const dismissFlash = () => setFlash(f => (f && f.phase === 'big' ? { ...f, phase: 'small' } : f));

  const onClockTeam = currentSlot ? teams.find(t => t.rosterId === currentSlot.currentRosterId) : null;
  const originalTeam = currentSlot && currentSlot.originalRosterId !== currentSlot.currentRosterId
    ? teams.find(t => t.rosterId === currentSlot.originalRosterId) : null;

  const myNextSlot = useMemo(() => {
    const pending = projection.filter(s => s.status === 'pending');
    const i = pending.findIndex(s => s.currentRosterId === myRosterId);
    return i >= 0 ? { ...pending[i], picksUntil: i } : null;
  }, [projection, myRosterId]);

  const takenIds = useMemo(() => {
    const s = new Set();
    picks.forEach(p => s.add(p.playerId));
    Object.values(keepers).forEach(arr => (arr || []).forEach(id => s.add(id)));
    return s;
  }, [picks, keepers]);

  const myQueue = useMemo(() => (draftQueues?.[myRosterId] || []).filter(id => !takenIds.has(id)), [draftQueues, myRosterId, takenIds]);
  const queueSet = useMemo(() => new Set(myQueue), [myQueue]);

  const available = useMemo(() => {
    const q = search.toLowerCase().trim();
    const toRow = ([id, p]) => ({
      id,
      name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
      position: p.position,
      team: p.team,
      adp: p.search_rank && p.search_rank < 9999 ? p.search_rank : null,
    });
    let rows;
    if (listMode === 'queue') {
      rows = myQueue.map(id => playerDB?.[id] && toRow([id, playerDB[id]])).filter(Boolean);
    } else {
      rows = Object.entries(playerDB || {})
        .filter(([id, p]) => p && p.position && p.status !== 'Retired' && !takenIds.has(id))
        .map(toRow)
        .sort((a, b) => {
          if (a.adp == null && b.adp == null) return a.name.localeCompare(b.name);
          if (a.adp == null) return 1;
          if (b.adp == null) return -1;
          return a.adp - b.adp;
        });
    }
    return rows
      .filter(p => posFilter === 'ALL' || p.position === posFilter)
      .filter(p => !q || p.name.toLowerCase().includes(q) || (p.team || '').toLowerCase().includes(q))
      .slice(0, 150);
  }, [playerDB, takenIds, search, posFilter, listMode, myQueue]);

  const incomingPending = (trades || []).filter(t => t.toRosterId === myRosterId && t.status === 'pending');
  const outgoingPending = (trades || []).filter(t => t.fromRosterId === myRosterId && t.status === 'pending');

  const handleTradeAction = async (trade, status) => {
    if (status === 'accepted' && !await ask('Accept this trade? Players and picks move right away.')) return;
    const r = await updateTradeStatus(trade.id, status);
    if (r && r.success === false) toast(r.errors?.join(' ') || 'Trade failed', 'red');
    else toast(status === 'accepted' ? 'Trade done — draft order updated' : status === 'rejected' ? 'Trade declined' : 'Offer withdrawn');
  };

  const handleSubmit = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    setError('');
    const result = await makeDraftPick({ rosterId: myRosterId, playerId: selected.id, expectedPickIndex: currentSlot?.pickIndex });
    setSubmitting(false);
    if (!result.success) { setError((result.errors || ['Pick rejected']).join('. ')); return; }
    setSelected(null);
  };

  if (!draftState.isActive) {
    return (
      <Card>
        <EmptyState title="The draft isn't live yet">This screen lights up when the commissioner starts the draft. Set up your queue so you're ready.</EmptyState>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <audio ref={audioRef} src={DRAFT_SOUND_URL} preload="auto" />

      {/* Full-screen pick slam. Meme overlay fires in both real and trial
          drafts — people doing mock runs want to see which players
          picked up meme tags this year. */}
      {flash && flash.phase === 'big' && (() => {
        const meme = memePicks?.[flash.playerId];
        const styles = meme ? MEME_TIER_STYLES[meme.tier] : null;
        const borderCls = styles?.border || 'border-cash/50';
        const accentCls = styles?.accent || 'text-cash';
        const gradientCls = styles?.gradient || 'from-ink-900 via-ink-800 to-ink-900';
        const chipCls = styles?.chip || '';
        return (
        <div className="fixed inset-0 z-[65] flex cursor-pointer items-center justify-center bg-black/85 p-4 backdrop-blur-sm" onClick={dismissFlash} role="button" aria-label="Dismiss pick announcement">
          <div className="w-full max-w-md animate-pick-slam md:max-w-3xl">
            <div className={cx('relative overflow-hidden rounded-3xl border-2 bg-gradient-to-br animate-pick-pulse', borderCls, gradientCls)}>
              <div className="pointer-events-none absolute inset-0 overflow-hidden"><div className="absolute bottom-0 top-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-pick-shine" /></div>
              <div className="relative flex flex-col items-center gap-5 p-7 text-center md:flex-row md:p-10 md:text-left">
                <div className="relative shrink-0">
                  <div className={cx('h-40 w-40 overflow-hidden rounded-full border-4 bg-ink-700 md:h-56 md:w-56', borderCls)}>
                    {flash.playerId && <img src={`https://sleepercdn.com/content/nfl/players/${flash.playerId}.jpg`} alt="" className="h-full w-full object-cover" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                  </div>
                  <div className={cx('absolute -bottom-1 -right-1 rounded-lg border-2 px-3 py-1 text-sm font-black', posPill(flash.pos))}>{flash.pos}</div>
                </div>
                <div className="min-w-0">
                  <div className={cx('text-sm font-bold', accentCls)}>{meme ? meme.title : 'The pick is in'} · {flash.round}.{String(flash.slot).padStart(2, '0')}</div>
                  <div className="mt-1 font-display text-2xl font-bold text-muted md:text-3xl">{flash.team}</div>
                  <div className="font-display text-5xl font-black leading-[0.95] text-chalk md:text-7xl">{flash.player}</div>
                  {flash.nflTeam && <div className="mt-2 text-lg font-semibold text-muted">{flash.nflTeam}</div>}
                  {meme && (
                    <div className="mt-3 flex flex-col items-center gap-1.5 md:items-start">
                      <div className={cx('inline-block rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide', chipCls)}>{meme.stat}</div>
                      <div className="text-sm font-medium text-chalk/90 md:text-base">{meme.message}</div>
                    </div>
                  )}
                </div>
              </div>
              <div className="relative border-t border-line bg-ink-850 px-5 py-3 text-center text-xs text-muted">Tap anywhere to close</div>
            </div>
          </div>
        </div>
      );})()}

      {/* Clock */}
      <Card className={cx('overflow-hidden p-0', isOnTheClock && 'ring-2 ring-cash', isOnTheClock && timerDanger && 'ring-signal')}>
        <div className={cx('flex items-center gap-4 p-4', isOnTheClock ? 'bg-cash/[0.1]' : '')}>
          <TeamAvatar team={onClockTeam} size={48} />
          <div className="min-w-0 flex-1">
            <div className={cx('text-xs font-bold', isOnTheClock ? 'text-cash' : 'text-muted')}>
              {isOnTheClock ? "You're on the clock" : 'On the clock'}
              {draftState.isTrial && <Badge tone="signal" className="ml-2">Trial</Badge>}
            </div>
            <div className="truncate font-display text-2xl font-extrabold leading-tight text-chalk">{isOnTheClock ? 'Make your pick' : onClockTeam?.teamName || '—'}</div>
            {currentSlot && (
              <div className="text-xs text-muted">
                Pick {currentSlot.round}.{String(currentSlot.slot).padStart(2, '0')} · #{currentSlot.pickIndex + 1} overall
                {originalTeam && <span className="text-signal"> · via {originalTeam.teamName}</span>}
              </div>
            )}
          </div>
          <div className="text-right">
            <div className={cx('font-display text-4xl font-black leading-none tabular', paused ? 'text-dim' : timerDanger ? 'text-signal-light' : 'text-chalk')}>
              {paused ? 'II' : formatClock(remaining)}
            </div>
            <div className="mt-1 text-[11px] text-dim">{paused ? 'Paused' : `${clockSecs}s clock`}</div>
          </div>
        </div>
        {!isOnTheClock && myNextSlot && (
          <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-sm">
            <span className="text-muted">Your next pick</span>
            <span className="font-semibold text-chalk">
              {myNextSlot.round}.{String(myNextSlot.slot).padStart(2, '0')}
              <span className="ml-2 text-cash">{myNextSlot.picksUntil === 1 ? 'up next' : `${myNextSlot.picksUntil} away`}</span>
            </span>
          </div>
        )}
      </Card>

      {/* Last pick */}
      {flash && flash.phase === 'small' && (
        <div className="flex items-center gap-3 rounded-2xl border border-sky/25 bg-sky/[0.07] px-3 py-2.5">
          <PlayerAvatar playerId={flash.playerId} name={flash.player} size={40} />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-sky">Last pick · {flash.round}.{String(flash.slot).padStart(2, '0')}</div>
            <div className="truncate text-sm font-semibold text-chalk">{flash.team} took {flash.player}</div>
          </div>
          <PosChip pos={flash.pos} />
        </div>
      )}

      {/* Trades */}
      {incomingPending.map(t => <TradeCard key={t.id} trade={t} teams={teams} myRosterId={myRosterId} onAction={handleTradeAction} />)}
      {outgoingPending.length > 0 && (
        <div className="text-xs text-muted">{outgoingPending.length} offer{outgoingPending.length > 1 ? 's' : ''} waiting on a reply — see Trades.</div>
      )}
      <Button variant="sky" block onClick={() => setTradeOpen(true)}>Make a trade</Button>

      {/* Player list */}
      <Card>
        <div className="space-y-3 p-4 pb-2">
          <Segmented
            value={listMode}
            onChange={setListMode}
            options={[{ value: 'all', label: 'Best available' }, { value: 'queue', label: `My queue (${myQueue.length})` }]}
          />
          <SearchInput value={search} onChange={setSearch} />
          <PosFilter value={posFilter} onChange={setPosFilter} />
        </div>
        {available.length === 0 ? (
          <EmptyState title={listMode === 'queue' ? 'Queue is empty' : 'No players found'} />
        ) : (
          <div className="divide-y divide-line">
            {available.map((p, i) => {
              const on = selected?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelected(on ? null : p)}
                  aria-pressed={on}
                  className={cx('flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left active:bg-ink-600', on && 'bg-cash/[0.1]')}
                >
                  <span className="w-7 shrink-0 text-right font-display text-sm font-bold text-dim">{listMode === 'queue' ? i + 1 : p.adp || '–'}</span>
                  <PlayerAvatar playerId={p.id} name={p.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-chalk">{p.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                      <PosChip pos={p.position} className="h-5 min-w-[2rem] text-[10px]" />
                      {p.team || 'FA'}
                      {listMode === 'all' && queueSet.has(p.id) && <span className="font-semibold text-sky">In queue</span>}
                    </div>
                  </div>
                  <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black', on ? 'border-cash bg-cash text-ink-900' : 'border-white/15 text-transparent')}>✓</span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Submit bar */}
      {isOnTheClock && (
        <div className="fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+70px)] z-30 border-t border-cash/30 bg-ink-900/95 px-4 py-3 backdrop-blur-md md:bottom-0 md:left-64">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <div className="min-w-0 flex-1">
              {selected ? (
                <div className="flex items-center gap-2">
                  <PosChip pos={selected.position} />
                  <span className="truncate font-semibold text-chalk">{selected.name}</span>
                </div>
              ) : (
                <span className="text-sm text-muted">Tap a player to select</span>
              )}
              {error && <div className="mt-0.5 text-xs text-signal-light">{error}</div>}
            </div>
            <Button variant="primary" size="lg" disabled={!selected || submitting} onClick={handleSubmit} className="shadow-glow">
              {submitting ? 'Drafting…' : 'Draft'}
            </Button>
          </div>
        </div>
      )}
      {isOnTheClock && <div className="h-20" aria-hidden />}

      <Sheet open={tradeOpen} onClose={() => setTradeOpen(false)} title="Make a trade" wide>
        <div className="px-4 pb-4">
          <TradeBuilder inSheet onSent={() => setTradeOpen(false)} />
        </div>
      </Sheet>
    </div>
  );
}
