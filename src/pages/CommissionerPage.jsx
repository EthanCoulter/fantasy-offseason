import React from 'react';
import useStore, { LOTTERY_SIZE, SEASON, pickHolder } from '../store';
import { Page, Card, CardHeader, Button, Badge, TeamAvatar, EmptyState, toast, cx } from '../components/ui';
import { TradeCard } from './TradePage';
import { Podium } from '../components/Celebrate';

const ORDINAL = n => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

function Step({ done, title, detail, action }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black', done ? 'bg-gold text-turf-900' : 'border-2 border-white/15 text-transparent')}>✓</span>
      <div className="min-w-0 flex-1">
        <div className={cx('text-[15px] font-semibold', done ? 'text-muted' : 'text-chalk')}>{title}</div>
        {detail && <div className="text-xs text-dim">{detail}</div>}
      </div>
      {action}
    </div>
  );
}

export default function CommissionerPage({ onNavigate }) {
  const {
    teams, draftPositions, setDraftPosition, setDraftPositionsFromStandings, trades, updateTradeStatus,
    keepers, getMaxKeeperSlots, lottery, draftState, teamAssets, applyLottery,
  } = useStore();

  const bySlot = {};
  Object.entries(draftPositions).forEach(([rid, pos]) => { bySlot[pos] = Number(rid); });
  const teamById = id => teams.find(t => t.rosterId === id);
  const assignedCount = teams.filter(t => draftPositions[t.rosterId]).length;
  const unassigned = teams.filter(t => !draftPositions[t.rosterId]);
  const pendingTrades = trades.filter(t => t.status === 'pending');

  const keeperStatus = teams.map(t => {
    const max = getMaxKeeperSlots(t.rosterId);
    const cap = max.offense + max.defense + (max.bonusOffense || 0) + (max.bonusDefense || 0);
    return { team: t, count: (keepers[t.rosterId] || []).length, cap };
  });
  const keepersDone = keeperStatus.filter(k => k.count >= k.cap).length;

  // Moving a team onto a taken slot swaps the two teams (store handles it).
  const move = (rosterId, to) => {
    if (to < 1 || to > 12) return;
    setDraftPosition(rosterId, to);
  };
  const assignNext = rosterId => {
    for (let s = 1; s <= 12; s++) if (!bySlot[s]) { setDraftPosition(rosterId, s); return; }
  };
  const fillFromStandings = async () => {
    if (!window.confirm('Set all 12 draft slots from Sleeper’s regular-season standings? Worst record picks 1st.')) return;
    await setDraftPositionsFromStandings();
    toast('Draft order set from standings');
  };

  const lotteryDone = lottery?.results?.length === LOTTERY_SIZE && lottery?.participants?.length === LOTTERY_SIZE;
  const applyResults = async () => {
    const lines = lottery.results.map((rid, i) => `Pick ${i + 1}: ${teamById(rid)?.teamName}`).join('\n');
    if (!window.confirm(`Update the draft order with the lottery results?\n\n${lines}\n\nEvery pick these teams own (traded or not) moves with them, in all 14 rounds.`)) return;
    const r = await applyLottery();
    if (r && r.success === false) toast(r.error || 'Couldn’t update the draft order', 'red');
    else toast('Draft order updated from the lottery');
  };

  const handleAction = async (trade, status) => {
    if (status === 'accepted' && !window.confirm('Force this trade through?')) return;
    const r = await updateTradeStatus(trade.id, status);
    if (r && r.success === false) toast(r.errors?.join(' ') || 'Trade failed', 'red');
    else toast(status === 'accepted' ? 'Trade accepted' : 'Trade rejected');
  };

  return (
    <Page title="Commish" subtitle={`Run the ${SEASON} offseason from here.`}>
      {/* Checklist */}
      <Card>
        <CardHeader title="Offseason checklist" />
        <div className="divide-y divide-white/[0.05] pb-1">
          <Step done={assignedCount === 12} title="Set the draft order" detail={`${assignedCount} of 12 slots filled`} />
          <Step
            done={!!lottery?.applied}
            title="Run the draft lottery"
            detail={lottery?.applied ? 'Picks 1–4 locked in' : `Slots 1–${LOTTERY_SIZE} spin for the top picks`}
            action={<Button size="sm" variant={lottery?.applied ? 'ghost' : 'secondary'} onClick={() => onNavigate?.('lottery')}>Open</Button>}
          />
          <Step done={keepersDone === teams.length} title="Managers set keepers" detail={`${keepersDone} of ${teams.length} teams full`} />
          <Step
            done={pendingTrades.length === 0}
            title="Clear pending trades"
            detail={pendingTrades.length ? `${pendingTrades.length} waiting` : 'Nothing waiting'}
          />
          <Step
            done={!!draftState?.startedAt && !draftState?.isTrial}
            title="Run the draft"
            detail={draftState?.isActive ? 'Live now' : 'Open the Draft room on the big screen'}
            action={<Button size="sm" variant="secondary" onClick={() => onNavigate?.('draftroom')}>Open</Button>}
          />
        </div>
      </Card>

      <Podium compact />

      {/* Lottery results */}
      {lotteryDone && (
        <Card className={cx(!lottery.applied && 'ring-1 ring-gold/50')}>
          <CardHeader title="Lottery results">
            {lottery.applied ? <Badge tone="sky">In the draft order</Badge> : <Badge tone="gold">Not applied yet</Badge>}
          </CardHeader>
          <div className="divide-y divide-white/[0.05]">
            {lottery.results.map((rid, i) => {
              const team = teamById(rid);
              const fromSlot = lottery.participants.indexOf(rid) + 1;
              const moved = fromSlot - (i + 1);
              const holder = pickHolder(teamAssets, rid, 1);
              const now = draftPositions[rid];
              return (
                <div key={rid} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-7 shrink-0 text-center font-display text-2xl font-black text-gold">{i + 1}</span>
                  <TeamAvatar team={team} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-chalk">
                      {team?.teamName}{i === 0 && <span className="ml-2 text-xs font-bold text-gold">won the lottery</span>}
                    </div>
                    <div className="truncate text-xs text-muted">
                      Finished {ORDINAL(13 - fromSlot)} · was slot {fromSlot}{!lottery.applied && now !== i + 1 ? `, now slot ${now ?? '–'}` : ''}
                    </div>
                    {holder && holder !== rid && (
                      <div className="truncate text-xs font-semibold text-flag">
                        Their 1st-rounder belongs to {teamById(holder)?.teamName} → becomes 1.{String(i + 1).padStart(2, '0')}
                      </div>
                    )}
                  </div>
                  {moved !== 0 && (
                    <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-xs font-bold', moved > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
                      {moved > 0 ? `▲ ${moved}` : `▼ ${-moved}`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {!lottery.applied && (
            <div className="border-t border-white/[0.06] p-4">
              <Button variant="primary" block onClick={applyResults}>Apply lottery to draft order</Button>
              <p className="mt-2 text-xs text-dim">Moves these four teams into slots 1–4. Traded picks follow the team they came from.</p>
            </div>
          )}
        </Card>
      )}

      {/* Draft order */}
      <Card>
        <CardHeader title="Draft order" meta={`${assignedCount}/12`}>
        </CardHeader>
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          <Button size="sm" variant="sky" onClick={fillFromStandings}>Fill from Sleeper standings</Button>
          <span className="self-center text-xs text-dim">Slot 1 picks first in all 14 rounds.</span>
        </div>
        <div className="divide-y divide-white/[0.05]">
          {Array.from({ length: 12 }, (_, i) => i + 1).map(slot => {
            const rid = bySlot[slot];
            const team = rid ? teamById(rid) : null;
            return (
              <div key={slot} className="flex min-h-[60px] items-center gap-3 px-4 py-2">
                <span className="w-7 shrink-0 text-center font-display text-2xl font-black text-gold">{slot}</span>
                {team ? (
                  <>
                    <TeamAvatar team={team} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold text-chalk">{team.teamName}</div>
                      <div className="flex items-center gap-2 text-xs text-muted">
                        {team.wins}–{team.losses} · finished {ORDINAL(13 - slot)}
                        {slot <= LOTTERY_SIZE && <Badge tone="gold">Lottery</Badge>}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button aria-label={`Move ${team.teamName} up`} disabled={slot === 1} onClick={() => move(rid, slot - 1)} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-muted active:bg-white/[0.12] disabled:opacity-25">▲</button>
                      <button aria-label={`Move ${team.teamName} down`} disabled={slot === 12} onClick={() => move(rid, slot + 1)} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-muted active:bg-white/[0.12] disabled:opacity-25">▼</button>
                    </div>
                  </>
                ) : (
                  <span className="text-sm text-dim">Open slot</span>
                )}
              </div>
            );
          })}
        </div>
        {unassigned.length > 0 && (
          <div className="border-t border-white/[0.06] px-4 py-3">
            <div className="mb-2 text-xs font-bold text-muted">Not placed yet</div>
            <div className="flex flex-wrap gap-2">
              {unassigned.map(t => (
                <button key={t.rosterId} onClick={() => assignNext(t.rosterId)} className="flex items-center gap-2 rounded-full bg-white/[0.06] py-1 pl-1 pr-3 text-sm font-semibold text-chalk active:bg-white/[0.12]">
                  <TeamAvatar team={t} size={26} />
                  {t.teamName}
                  <span className="text-gold">+</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Pending trades */}
      <div className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-chalk">Pending trades</h2>
        {pendingTrades.length === 0 ? (
          <Card><EmptyState title="Nothing waiting" /></Card>
        ) : pendingTrades.map(t => <TradeCard key={t.id} trade={t} teams={teams} isCommish onAction={handleAction} />)}
      </div>

      {/* Keeper status */}
      <Card>
        <CardHeader title="Keepers by team" meta={`${keepersDone}/${teams.length} full`} />
        <div className="divide-y divide-white/[0.05] pb-1">
          {keeperStatus.map(({ team, count, cap }) => (
            <div key={team.rosterId} className="flex items-center gap-3 px-4 py-2.5">
              <TeamAvatar team={team} size={30} />
              <div className="min-w-0 flex-1 truncate text-sm font-semibold text-chalk">{team.teamName}</div>
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08]">
                <div className={cx('h-full rounded-full', count >= cap ? 'bg-gold' : 'bg-sky')} style={{ width: `${Math.min(100, (count / Math.max(cap, 1)) * 100)}%` }} />
              </div>
              <span className={cx('w-10 text-right text-sm font-bold tabular', count >= cap ? 'text-gold' : 'text-muted')}>{count}/{cap}</span>
            </div>
          ))}
        </div>
      </Card>
    </Page>
  );
}
