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
    <div className={cx('flex h-14 min-w-[4.25rem] shrink-0 flex-col items-center justify-center rounded-xl border px-2', traded ? 'border-flag/30 bg-flag/[0.07]' : 'border-white/[0.07] bg-white/[0.04]')}>
      <div className="font-display text-xl font-extrabold leading-none text-chalk">
        {pick.position ? `${pick.round}.${String(pick.position).padStart(2, '0')}` : `R${pick.round}`}
      </div>
      <div className={cx('mt-0.5 text-[10px] font-semibold', traded ? 'text-flag' : 'text-dim')}>{traded ? 'via trade' : 'own'}</div>
    </div>
  );
}

function QuickCard({ onClick, value, label, tone = 'chalk', hint }) {
  const tones = { chalk: 'text-chalk', gold: 'text-gold', sky: 'text-sky', flag: 'text-flag' };
  return (
    <button onClick={onClick} className="rounded-2xl border border-white/[0.06] bg-white/[0.035] p-3.5 text-left transition-colors hover:bg-white/[0.06] active:bg-white/[0.08]">
      <div className={cx('font-display text-3xl font-extrabold leading-none', tones[tone])}>{value}</div>
      <div className="mt-1.5 text-xs font-semibold text-muted">{label}</div>
      {hint && <div className="mt-0.5 text-[11px] text-dim">{hint}</div>}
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
    <div className="space-y-5">
      {/* Hero */}
      <Card className={cx('relative overflow-hidden p-5', myPlace === 1 && 'border-[#ffd36b]/40 bg-gradient-to-b from-[#2a2410] to-turf-850', myPlace === 2 && 'border-[#cfd8e0]/30', myPlace === 3 && 'border-[#d9925a]/30')}>
        {myPlace === 1 && <Fireworks intensity={1.2} />}
        <div className="pointer-events-none absolute -right-6 -top-8 select-none font-display text-[9rem] font-black leading-none text-white/[0.04]" aria-hidden>
          {draftPos || '—'}
        </div>
        <div className="relative flex items-center gap-4">
          <TeamAvatar team={myTeam} size={60} className="ring-2 ring-gold/40" />
          <div className="min-w-0 flex-1">
            {myPlace && <div className="mb-2"><PlaceBanner place={myPlace} /></div>}
            <h1 className={cx('truncate font-display text-3xl font-extrabold leading-none', myPlace === 1 ? 'champ-text' : 'text-chalk')}>{myTeam.teamName}</h1>
            <p className="mt-1 truncate text-sm text-muted">
              {myTeam.displayName} <span className="text-dim">·</span> {myTeam.wins}–{myTeam.losses}
            </p>
          </div>
        </div>
        <div className="relative mt-5 flex items-end justify-between gap-4 border-t border-white/[0.06] pt-4">
          <div>
            <div className="text-xs font-semibold text-muted">{YEAR} draft slot</div>
            <div className="font-display text-5xl font-black leading-none text-gold">{draftPos ? `#${draftPos}` : 'TBD'}</div>
          </div>
          {inLottery && (
            <button onClick={() => onNavigate?.('lottery')} className="rounded-full bg-gold/15 px-3 py-1.5 text-xs font-bold text-gold">
              {lotteryLive ? 'Lottery is live' : 'In the lottery'}
            </button>
          )}
          {draftState?.isActive && (
            <button onClick={() => onNavigate?.('draft')} className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-bold text-white">
              Draft is live
            </button>
          )}
        </div>
      </Card>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-2.5">
        <QuickCard onClick={() => onNavigate?.('keepers')} value={`${keeperCount}/${keeperMax}`} label="Keepers" tone={keeperCount >= keeperMax ? 'gold' : 'chalk'} />
        <QuickCard onClick={() => onNavigate?.('draft')} value={thisYearPicks.length} label={`${YEAR} picks`} tone="sky" />
        <QuickCard onClick={() => onNavigate?.('trades')} value={incoming || completedTrades.length} label={incoming ? 'Offers waiting' : 'Trades made'} tone={incoming ? 'gold' : 'flag'} />
      </div>

      <Podium compact />

      {(burned.offense > 0 || burned.defense > 0) && (
        <Notice tone="flag" title="Keeper slots used in trades">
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
          <div className="divide-y divide-white/[0.05] pb-1">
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
          <div className="divide-y divide-white/[0.05]">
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
                      {sent.map(a => <div key={a.id} className="text-red-300">{fmt(a)}</div>)}
                    </div>
                    <div>
                      <div className="mb-0.5 text-[11px] font-semibold text-dim">Got</div>
                      {got.map(a => <div key={a.id} className="text-emerald-300">{fmt(a)}</div>)}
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
