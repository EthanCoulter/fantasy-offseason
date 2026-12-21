import React, { useState, useMemo } from 'react';
import useStore, { isOffensiveForTeam, BASE_OFFENSE_KEEPERS, BASE_DEFENSE_KEEPERS } from '../store';
import { Page, Card, Notice, PlayerAvatar, PosChip, SearchInput, EmptyState, toast, cx } from '../components/ui';

function Slot({ player, burned, bonus }) {
  if (burned) {
    return (
      <div className="flex shrink-0 flex-col items-center gap-1">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed border-signal/50 text-[9px] font-bold text-signal">TRADED</div>
        <div className="h-4 text-[10px] font-semibold text-signal/80">Used</div>
      </div>
    );
  }
  if (!player) {
    return (
      <div className="flex shrink-0 flex-col items-center gap-1">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed border-white/15 text-lg text-dim">+</div>
        <div className="h-4 text-[10px] text-dim">Open</div>
      </div>
    );
  }
  const last = player.name.split(' ').slice(-1)[0];
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className="relative h-11 w-11">
        {/* Solid disc behind the photo: Sleeper headshots are transparent cut-outs. */}
        <div className={cx('h-11 w-11 overflow-hidden rounded-full bg-ink-600 ring-2', bonus ? 'ring-sky' : 'ring-cash')}>
          <PlayerAvatar playerId={player.id} name={player.name} size={44} className="bg-ink-600" />
        </div>
        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-md bg-ink-850">
          <PosChip pos={player.position} className="h-4 min-w-[1.75rem] px-1 text-[9px]" />
        </span>
      </div>
      <div className="h-4 max-w-[3.25rem] truncate text-[10px] font-semibold text-chalk">{last}</div>
    </div>
  );
}

export default function KeepersPage() {
  const { currentUser, teams, playerDB, keepers, setKeepers, draftPositions, getMaxKeeperSlots, bonusPlayers, trades, keepersLocked } = useStore();
  const [search, setSearch] = useState('');

  const myRosterId = currentUser?.rosterId;
  const myTeam = teams.find(t => t.rosterId === myRosterId);
  const myKeepers = useMemo(() => keepers[myRosterId] || [], [keepers, myRosterId]);
  const locked = keepersLocked();

  const maxSlots = getMaxKeeperSlots(myRosterId);
  const maxOffense = maxSlots.offense;
  const maxDefense = maxSlots.defense;

  const bonusIdSet = useMemo(() => new Set(bonusPlayers?.[myRosterId] || []), [bonusPlayers, myRosterId]);

  // Who owns each player right now: the Sleeper roster, then every accepted
  // trade in order. Sleeper rosters never change for in-app trades, so this
  // is how a traded-for player shows up for the new owner (and drops off
  // the old owner's list).
  const playerOwnership = useMemo(() => {
    const ownership = {};
    (teams || []).forEach(t => (t.players || []).forEach(pid => { ownership[pid] = t.rosterId; }));
    (trades || [])
      .filter(t => t && t.status === 'accepted')
      .slice()
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      .forEach(trade => {
        (trade.fromAssets || []).filter(a => a.type === 'player').forEach(p => { ownership[p.id] = trade.toRosterId; });
        (trade.toAssets || []).filter(a => a.type === 'player').forEach(p => { ownership[p.id] = trade.fromRosterId; });
      });
    return ownership;
  }, [teams, trades]);

  const toPlayer = id => {
    const p = playerDB[id];
    if (!p) return null;
    return { id, name: p.full_name || `${p.first_name} ${p.last_name}`, position: p.position, team: p.team, full_name: p.full_name };
  };

  // Everyone I can keep: players I own now, plus anyone already marked as
  // my keeper (bonus-locked players come in through trades).
  const allMine = useMemo(() => {
    const ids = new Set(myKeepers);
    Object.entries(playerOwnership).forEach(([pid, rid]) => { if (rid === myRosterId) ids.add(pid); });
    bonusIdSet.forEach(id => ids.add(id));
    const order = ['QB', 'RB', 'WR', 'TE', 'K'];
    return [...ids]
      .map(toPlayer)
      .filter(Boolean)
      .sort((a, b) => {
        const ai = order.indexOf(a.position); const bi = order.indexOf(b.position);
        return ((ai < 0 ? 9 : ai) - (bi < 0 ? 9 : bi)) || a.name.localeCompare(b.name);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerOwnership, myRosterId, myKeepers, bonusIdSet, playerDB]);

  const isOff = p => isOffensiveForTeam(p, myTeam);
  const keptPlayers = myKeepers.map(toPlayer).filter(Boolean);
  const regularOffense = keptPlayers.filter(p => isOff(p) && !bonusIdSet.has(p.id));
  const regularDefense = keptPlayers.filter(p => !isOff(p) && !bonusIdSet.has(p.id));
  const bonusOffense = keptPlayers.filter(p => isOff(p) && bonusIdSet.has(p.id));
  const bonusDefense = keptPlayers.filter(p => !isOff(p) && bonusIdSet.has(p.id));

  const q = search.toLowerCase().trim();
  const filtered = allMine.filter(p => !q || p.name.toLowerCase().includes(q) || (p.position || '').toLowerCase().includes(q) || (p.team || '').toLowerCase().includes(q));
  const offenseList = filtered.filter(isOff);
  const defenseList = filtered.filter(p => !isOff(p));

  const toggleKeeper = async (player) => {
    if (locked) { toast('Keepers are locked — the draft has started.', 'red'); return; }
    if (bonusIdSet.has(player.id)) { toast(`${player.name} is locked in from a trade.`, 'sky'); return; }
    const isSelected = myKeepers.includes(player.id);
    if (isSelected) {
      await setKeepers(myRosterId, myKeepers.filter(id => id !== player.id));
      toast(`Removed ${player.name}`);
      return;
    }
    const off = isOff(player);
    if (off && regularOffense.length >= maxOffense) { toast(`Offense is full (${maxOffense}). Remove someone first.`, 'red'); return; }
    if (!off && regularDefense.length >= maxDefense) { toast(`Defense is full (${maxDefense}). Remove someone first.`, 'red'); return; }
    await setKeepers(myRosterId, [...myKeepers, player.id]);
    toast(`Keeping ${player.name}`);
  };

  const renderList = (list, title, used, max) => (
    <Card>
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <h2 className="font-display text-xl font-bold leading-none text-chalk">{title}</h2>
        <span className={cx('text-xs font-bold', used >= max ? 'text-cash' : 'text-muted')}>{used} of {max}</span>
      </div>
      {list.length === 0 ? (
        <div className="px-4 pb-4 text-sm text-dim">{q ? 'No matches.' : 'No players.'}</div>
      ) : (
        <div className="divide-y divide-line pb-1">
          {list.map(player => {
            const selected = myKeepers.includes(player.id);
            const bonus = bonusIdSet.has(player.id);
            const full = isOff(player) ? regularOffense.length >= maxOffense : regularDefense.length >= maxDefense;
            const dimmed = !selected && !bonus && (full || locked);
            return (
              <button
                key={player.id}
                onClick={() => toggleKeeper(player)}
                aria-pressed={selected}
                className={cx(
                  'flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-ink-600',
                  selected && !bonus && 'bg-cash/[0.08]',
                  bonus && 'bg-sky/[0.06]',
                  dimmed && 'opacity-45'
                )}
              >
                <PlayerAvatar playerId={player.id} name={player.name} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold text-chalk">{player.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    <PosChip pos={player.position} className="h-5 min-w-[2rem] text-[10px]" />
                    {player.team || 'FA'}
                    {playerOwnership[player.id] === myRosterId && !(myTeam?.players || []).includes(player.id) && <span className="text-sky">via trade</span>}
                  </div>
                </div>
                <span
                  className={cx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-black transition-colors',
                    bonus ? 'border-sky bg-sky text-ink-900' : selected ? 'border-cash bg-cash text-ink-900' : 'border-white/20 text-transparent'
                  )}
                  aria-hidden
                >
                  {bonus ? (
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-label="Locked"><path d="M6 8V6a4 4 0 1 1 8 0v2h1a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zm2 0h4V6a2 2 0 1 0-4 0z" /></svg>
                  ) : (
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden><path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );

  return (
    <Page
      title="Keepers"
      subtitle={`Keep up to ${maxOffense} on offense and ${maxDefense} on defense. Taps save right away.`}
    >
      {locked && <Notice tone="red" title="Keepers are locked">The draft has started, so keepers can't change.</Notice>}
      {!draftPositions[myRosterId] && !locked && (
        <Notice tone="sky">Draft slots aren't set yet. You can still pick keepers.</Notice>
      )}

      {/* Slot rack */}
      <Card className="sticky top-[calc(4.25rem+env(safe-area-inset-top))] z-30 p-3.5 md:top-4">
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="text-sm font-bold text-chalk">Your keepers</span>
          <span className="text-xs text-muted">Offense {regularOffense.length}/{maxOffense} · Defense {regularDefense.length}/{maxDefense}</span>
        </div>
        <div className="-mx-1 flex items-start gap-2 overflow-x-auto px-1 no-scrollbar">
          {Array.from({ length: BASE_OFFENSE_KEEPERS }, (_, i) => (
            <Slot key={regularOffense[i]?.id ?? `o${i}`} player={regularOffense[i]} burned={i >= maxOffense} />
          ))}
          {bonusOffense.map(p => <Slot key={p.id} player={p} bonus />)}
          <span className="mx-0.5 mt-1 h-10 w-px shrink-0 bg-white/10" aria-hidden />
          {Array.from({ length: BASE_DEFENSE_KEEPERS }, (_, i) => (
            <Slot key={regularDefense[i]?.id ?? `d${i}`} player={regularDefense[i]} burned={i >= maxDefense} />
          ))}
          {bonusDefense.map(p => <Slot key={p.id} player={p} bonus />)}
        </div>
      </Card>

      {(maxSlots.bonusOffense > 0 || maxSlots.bonusDefense > 0) && (
        <Notice tone="sky">Players with a lock came to you in a trade that gave you extra players. They're kept automatically and don't use a regular slot.</Notice>
      )}

      <SearchInput value={search} onChange={setSearch} placeholder="Search your roster" />

      {allMine.length === 0 ? (
        <Card><EmptyState title={Object.keys(playerDB).length === 0 ? 'Loading players…' : 'No players on your roster'} /></Card>
      ) : (
        <>
          {renderList(offenseList, 'Offense', regularOffense.length, maxOffense)}
          {renderList(defenseList, 'Defense', regularDefense.length, maxDefense)}
        </>
      )}
    </Page>
  );
}
