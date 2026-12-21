import React from 'react';
import useStore, { BASE_OFFENSE_KEEPERS, BASE_DEFENSE_KEEPERS, YEARS } from '../store';
import { Card, CardHeader, Notice, PlayerRow, TeamAvatar, EmptyState, cx } from '../components/ui';
import { Fireworks, Podium, PlaceBanner } from '../components/Celebrate';
import { usePlace } from '../utils/podium';

// The draft year comes from the league season, not the calendar (the offseason
// for the 2027 draft runs while it is still 2026 on the calendar).
const YEAR = YEARS[0];

function PickChip({ pick, mine }) {
  const traded = pick.originalRosterId !== mine;
  return (
    <div className={cx('relative flex h-[58px] min-w-[4.5rem] shrink-0 flex-col items-center justify-center overflow-hidden rounded-[14px] px-2', traded ? 'bg-signal/[0.1]' : 'bg-ink-700')}>
      {traded && <span className="absolute inset-x-0 top-0 h-[3px] bg-signal" />}
      <div className="font-display text-[19px] font-extrabold leading-none tabular text-chalk">
        {pick.position ? `${pick.round}.${String(pick.position).padStart(2, '0')}` : `R${pick.round}`}
      </div>
      <div className={cx('mt-1 text-[10px] font-semibold', traded ? 'text-signal-light' : 'text-dim')}>{traded ? 'Acquired' : 'Own'}</div>
    </div>
  );
}

function StatCell({ onClick, value, label, tone = 'chalk' }) {
  const tones = { chalk: 'text-chalk', cash: 'text-cash', sky: 'text-sky', signal: 'text-signal-light', flag: 'text-signal-light' };
  return (
    <button onClick={onClick} className="press flex flex-col items-start px-4 py-3.5 text-left active:bg-ink-700">
      <div className={cx('font-display display-slant text-[28px] font-black leading-none tabular', tones[tone])}>{value}</div>
      <div className="mt-1.5 text-[12px] font-medium text-muted">{label}</div>
    </button>
  );
}

export default function MyTeamPage({ onNavigate }) {
  const { currentUser, teams, getAssets, draftPositions, trades, slotsBurned, getMaxKeeperSlots, draftState, lottery } = useStore();
  const myRosterId = currentUser?.rosterId;
  const myTeam = teams.find(t => t.rosterId === myRosterId);
  const assets = getAssets(myRosterId);
  const draftPos = draftPositions[myRosterId];
  const burned = slotsBurned[myRosterId] || { offense: 0, defense: 0 };
  const maxSlots = getMaxKeeperSlots(myRosterId);

  const byRoundSlot = (a, b) => a.round - b.round || (a.position || 0) - (b.position || 0);
  const thisYearPicks = (assets.picks || []).filter(p => p.year === YEAR).sort(byRoundSlot);
  const nextYearPicks = (assets.picks || []).filter(p => p.year === YEAR + 1).sort(byRoundSlot);
  const completedTrades = trades
    .filter(t => (t.fromRosterId === myRosterId || t.toRosterId === myRosterId) && t.status === 'accepted')
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const incoming = trades.filter(t => t.toRosterId === myRosterId && t.status === 'pending').length;

  const myPlace = usePlace(myRosterId);
  if (!myTeam) return null;

  const keeperCount = assets.players?.length || 0;
  const keeperMax = (maxSlots.offense || 0) + (maxSlots.defense || 0) + (maxSlots.bonusOffense || 0) + (maxSlots.bonusDefense || 0);
  const inLottery = draftPos && draftPos <= 4;
  const lotteryLive = lottery?.participants?.includes(myRosterId) && !lottery?.applied;

  return (
    <div className="space-y-3.5">
      {/* Hero: broadcast lower-third with a jersey-style slot number */}
      <section className={cx('relative overflow-hidden rounded-panel border bg-ink-800', myPlace === 1 ? 'border-medal/40' : 'border-line')}>
        {myPlace === 1 && <Fireworks intensity={1.2} />}
        <div className="relative flex items-center gap-3.5 px-4 pb-4 pt-4">
          <TeamAvatar team={myTeam} size={56} />
          <div className="min-w-0 flex-1">
            <h1 className={cx('line-clamp-2 font-display display-slant text-[26px] font-black leading-[0.98] tracking-tight', myPlace === 1 ? 'champ-text' : 'text-chalk')}>{myTeam.teamName}</h1>
            <p className="mt-1 truncate text-[13px] text-muted">
              {myTeam.displayName} <span className="px-1 text-dim">/</span> <span className="tabular">{myTeam.wins}–{myTeam.losses}</span>
            </p>
          </div>
        </div>
        {myPlace && <div className="relative px-4 pb-4"><PlaceBanner place={myPlace} /></div>}
        <div className="relative flex items-stretch border-t border-line">
          <div className="flex flex-1 flex-col justify-center px-4 py-4">
            <div className="text-[12px] font-medium text-muted">{YEAR} draft slot</div>
            <div className="mt-1 text-[15px] font-semibold text-chalk">
              {draftPos ? <>{draftPos}{['th', 'st', 'nd', 'rd'][draftPos] || 'th'} pick, every round</> : 'Not set yet'}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {draftState?.isActive && (
                <button onClick={() => onNavigate?.('draft')} className="press flex h-8 items-center gap-2 rounded-full bg-signal px-3 text-[12px] font-bold text-chalk">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Draft is live
                </button>
              )}
              {inLottery && (
                <button onClick={() => onNavigate?.('lottery')} className="press h-8 rounded-full bg-cash/15 px-3 text-[12px] font-bold text-cash">
                  {lotteryLive ? 'Lottery is live' : 'In the lottery'}
                </button>
              )}
            </div>
          </div>
          <div className="relative flex w-[44%] items-center justify-center overflow-hidden bg-cash">
            <span className="absolute inset-y-0 -left-4 w-8 -skew-x-12 bg-ink-800" aria-hidden />
            <span className="font-display display-slant pl-3 text-[84px] font-black leading-none tracking-tighter tabular text-ink-950">
              {draftPos || '–'}
            </span>
          </div>
        </div>
      </section>

      {/* Quick stats: one strip, three cells */}
      <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-panel border border-line bg-ink-800">
        <StatCell onClick={() => onNavigate?.('keepers')} value={`${keeperCount}/${keeperMax}`} label="Keepers" tone={keeperCount >= keeperMax ? 'cash' : 'chalk'} />
        <StatCell onClick={() => onNavigate?.('draft')} value={thisYearPicks.length} label={`${YEAR} picks`} tone="sky" />
        <StatCell onClick={() => onNavigate?.('trades')} value={incoming || completedTrades.length} label={incoming ? 'Offers waiting' : 'Trades made'} tone={incoming ? 'cash' : 'chalk'} />
      </div>

      <Podium compact />

      {(burned.offense > 0 || burned.defense > 0) && (
        <Notice tone="signal" title="Keeper slots used in trades">
          {burned.offense > 0 && <>You can keep {maxSlots.offense} of {BASE_OFFENSE_KEEPERS} offensive players. </>}
          {burned.defense > 0 && <>You can keep {maxSlots.defense} of {BASE_DEFENSE_KEEPERS} defenders.</>}
        </Notice>
      )}

      {/* Keepers */}
      <Card>
        <CardHeader title="Keepers" meta={`${keeperCount} of ${keeperMax}`} />
        {keeperCount === 0 ? (
          <EmptyState title="No keepers yet">Pick who you're keeping on the Keepers tab.</EmptyState>
        ) : (
          <div className="divide-y divide-line pb-1">
            {assets.players.map(player => (
              <PlayerRow key={player.id} player={player} />
            ))}
          </div>
        )}
      </Card>

      {/* Picks */}
      {[{ year: YEAR, picks: thisYearPicks }, { year: YEAR + 1, picks: nextYearPicks }].map(({ year, picks }) => (
        <Card key={year}>
          <CardHeader title={`${year} picks`} meta={`${picks.length} total`} />
          {picks.length === 0 ? (
            <div className="px-4 pb-4 text-sm text-dim">{year === YEAR && !draftPos ? 'Waiting on draft slots.' : 'No picks.'}</div>
          ) : (
            <div className="-mt-1 flex gap-2 overflow-x-auto px-4 pb-4 no-scrollbar">
              {picks.map(p => <PickChip key={p.id} pick={p} mine={myRosterId} />)}
            </div>
          )}
        </Card>
      ))}

      {/* Trade history */}
      {completedTrades.length > 0 && (
        <Card>
          <CardHeader title="Your trades" meta={completedTrades.length} />
          <div className="divide-y divide-line">
            {completedTrades.map(trade => {
              const iSent = trade.fromRosterId === myRosterId;
              const other = teams.find(t => t.rosterId === (iSent ? trade.toRosterId : trade.fromRosterId));
              const sent = iSent ? trade.fromAssets : trade.toAssets;
              const got = iSent ? trade.toAssets : trade.fromAssets;
              const fmt = a => (a.type === 'pick' ? a.label : `${a.name} (${a.position})`);
              return (
                <div key={trade.id} className="px-4 py-3">
                  <div className="mb-2 flex items-center gap-2">
                    <TeamAvatar team={other} size={22} />
                    <span className="text-sm font-semibold text-chalk">{other?.teamName}</span>
                    <span className="ml-auto text-xs text-dim">{new Date(trade.timestamp).toLocaleDateString()}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <div className="mb-0.5 text-[11px] font-semibold text-dim">Sent</div>
                      {sent.map(a => <div key={a.id} className="text-signal-light">− {fmt(a)}</div>)}
                    </div>
                    <div>
                      <div className="mb-0.5 text-[11px] font-semibold text-dim">Got</div>
                      {got.map(a => <div key={a.id} className="text-cash">+ {fmt(a)}</div>)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
