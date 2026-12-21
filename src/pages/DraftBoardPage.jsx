import React, { useMemo, useState } from 'react';
import useStore, { ROUNDS, YEARS } from '../store';
import { Page, Card, Segmented, PlayerAvatar, PosChip, TeamAvatar, EmptyState, Medal, cx } from '../components/ui';
import { usePodium, PLACE_CELL } from '../utils/podium';

// Round-based view for future draft years (no commissioner slot numbers yet).
// For each round 1..ROUNDS, list every original roster's pick, showing
// current owner (and flagging traded ones).
function FutureYearRoundView({ teams, teamAssets, selectedYear, teamColors, getTeamShort, getTeamName }) {
  // Build: picksByRound[round] = [{ originalRosterId, currentOwner, wasTraded }]
  const picksByRound = {};
  for (let r = 1; r <= ROUNDS; r++) picksByRound[r] = [];

  teams.forEach(team => {
    const assets = teamAssets[team.rosterId];
    (assets?.picks || []).forEach(pick => {
      if (pick.year !== selectedYear) return;
      picksByRound[pick.round]?.push({
        originalRosterId: pick.originalRosterId,
        currentOwner: team.rosterId,
        wasTraded: pick.originalRosterId !== team.rosterId,
      });
    });
  });

  // Stable order within a round: by original roster id
  Object.values(picksByRound).forEach(arr =>
    arr.sort((a, b) => a.originalRosterId - b.originalRosterId)
  );

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-b from-turf-800 to-turf-850 overflow-hidden">
      <div className="divide-y divide-white/[0.05]">
        {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(round => (
          <div key={round} className="px-5 py-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg bg-[#183026] border border-[#284636] flex items-center justify-center">
                <span className="text-base font-black text-white">{round}</span>
              </div>
              <div className="text-xs font-semibold uppercase tracking-widest text-[#a3b8ab]">
                Round {round}
              </div>
              <span className="text-[10px] text-[#6f8a7b] ml-auto">
                {picksByRound[round].length} picks
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {picksByRound[round].map((p, i) => (
                <div
                  key={i}
                  className={`rounded-lg px-2 py-2 text-center border ${
                    p.wasTraded
                      ? 'border-[#ff7a45]/40 bg-[#ff7a45]/10'
                      : 'border-[#e3a83d]/20 bg-[#e3a83d]/5'
                  }`}
                  title={
                    p.wasTraded
                      ? `Originally ${getTeamName(p.originalRosterId)}, now ${getTeamName(p.currentOwner)}`
                      : getTeamName(p.currentOwner)
                  }
                >
                  <div
                    className="text-[10px] font-bold truncate leading-tight"
                    style={{ color: teamColors[p.originalRosterId] }}
                  >
                    {getTeamShort(p.originalRosterId)}
                  </div>
                  {p.wasTraded && (
                    <div
                      className="text-[9px] font-semibold truncate leading-tight"
                      style={{ color: teamColors[p.currentOwner] }}
                    >
                      [→ {getTeamShort(p.currentOwner)}]
                    </div>
                  )}
                  <div className="text-[9px] text-[#a3b8ab] mt-0.5">R{round}</div>
                </div>
              ))}
              {picksByRound[round].length === 0 && (
                <div className="col-span-full text-xs text-[#6f8a7b] italic">No picks</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DraftBoardPage() {
  const { byRoster: places } = usePodium();
  const { teams, teamAssets, draftPositions, draftState, currentUser } = useStore();
  const [selectedYear, setSelectedYear] = useState(YEARS[0]);
  const [round, setRound] = useState(1);
  const isCurrentYear = selectedYear === YEARS[0];
  const me = currentUser?.rosterId;

  const rankToTeam = {};
  Object.entries(draftPositions).forEach(([rosterId, rank]) => { rankToTeam[rank] = Number(rosterId); });

  // matrix[round][slot] = { currentOwner, originalOwner, pick }
  const pickMatrix = {};
  for (let r = 1; r <= ROUNDS; r++) {
    pickMatrix[r] = {};
    for (let rank = 1; rank <= 12; rank++) pickMatrix[r][rank] = null;
  }
  teams.forEach(team => {
    (teamAssets[team.rosterId]?.picks || []).forEach(pick => {
      if (pick.year !== selectedYear || !pick.position) return;
      pickMatrix[pick.round][pick.position] = { currentOwner: team.rosterId, originalOwner: pick.originalRosterId, pick };
    });
  });

  // Players already drafted, keyed by round + slot.
  const made = useMemo(() => {
    const m = {};
    (draftState?.picks || []).forEach(p => { m[`${p.round}_${p.slot}`] = p; });
    return m;
  }, [draftState?.picks]);

  const teamById = id => teams.find(t => t.rosterId === id);
  const getTeamName = id => teamById(id)?.teamName || '—';
  const getTeamShort = id => (teamById(id)?.teamName || '—').substring(0, 14);

  const teamColors = {};
  teams.forEach((t, i) => {
    const hues = [180, 30, 280, 120, 0, 210, 50, 330, 160, 90, 260, 20];
    teamColors[t.rosterId] = `hsl(${hues[i % 12]}, 60%, 62%)`;
  });

  const anyAssigned = Object.keys(draftPositions).length > 0;
  const madeCount = Object.keys(made).length;

  return (
    <Page title="Draft board" subtitle={anyAssigned ? `${madeCount ? `${madeCount} picks made · ` : ''}Traded picks are orange.` : 'Waiting on draft slots.'}>
      <Segmented className="max-w-xs" value={selectedYear} onChange={setSelectedYear} options={YEARS.map(y => ({ value: y, label: String(y) }))} />

      {!anyAssigned && isCurrentYear ? (
        <Card><EmptyState title="No draft order yet">The commissioner sets draft slots (and runs the lottery) first.</EmptyState></Card>
      ) : isCurrentYear ? (
        <>
          {/* Phone: one round at a time */}
          <div className="md:hidden">
            <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 no-scrollbar">
              {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(r => (
                <button key={r} onClick={() => setRound(r)} className={cx('h-9 min-w-[2.75rem] shrink-0 rounded-full px-3 text-sm font-bold', round === r ? 'bg-chalk text-turf-900' : 'bg-white/[0.06] text-muted')}>
                  R{r}
                </button>
              ))}
            </div>
            <Card className="overflow-hidden">
              <div className="divide-y divide-white/[0.05]">
                {Array.from({ length: 12 }, (_, i) => i + 1).map(rank => {
                  const slot = pickMatrix[round][rank];
                  const m = made[`${round}_${rank}`];
                  const traded = slot && slot.currentOwner !== slot.originalOwner;
                  const owner = m ? m.rosterId : slot?.currentOwner;
                  const mine = owner === me;
                  const place = places[owner];
                  return (
                    <div key={rank} className={cx('flex min-h-[60px] items-center gap-3 px-4 py-2', mine && 'bg-gold/[0.07]', place && PLACE_CELL[place])}>
                      <span className="w-11 shrink-0 font-display text-lg font-extrabold text-dim">{round}.{String(rank).padStart(2, '0')}</span>
                      {m ? (
                        <>
                          <PlayerAvatar playerId={m.playerId} name={m.playerName} size={38} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[15px] font-semibold text-chalk">{m.playerName}</div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-muted"><PosChip pos={m.position} className="h-5 min-w-[2rem] text-[10px]" /><span className="truncate">{getTeamName(m.rosterId)}</span>{place && <Medal place={place} size={16} />}</div>
                          </div>
                        </>
                      ) : slot ? (
                        <>
                          <TeamAvatar team={teamById(slot.currentOwner)} size={34} />
                          <div className="min-w-0 flex-1">
                            <div className={cx('truncate text-[15px] font-semibold', mine ? 'text-gold' : 'text-chalk')}>{getTeamName(slot.currentOwner)}</div>
                            {traded && <div className="truncate text-xs font-semibold text-flag">via {getTeamName(slot.originalOwner)}</div>}
                          </div>
                        </>
                      ) : (
                        <span className="text-sm text-dim">—</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Desktop / big screen: full grid */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-black/20">
                    <th className="sticky left-0 w-12 border-r border-white/[0.06] bg-turf-900 px-3 py-2 text-left text-[11px] font-semibold text-muted">Rd</th>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(pos => (
                      <th key={pos} className="min-w-[112px] px-2 py-2 text-center text-[11px] font-semibold text-muted">
                        <div>Pick {pos}</div>
                        <div className="truncate text-[10px] font-normal text-dim">{rankToTeam[pos] ? getTeamShort(rankToTeam[pos]) : '—'}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(r => (
                    <tr key={r}>
                      <td className="sticky left-0 border-r border-white/[0.06] bg-turf-850 px-3 py-2.5 text-center font-display text-base font-bold text-chalk">{r}</td>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map(rank => {
                        const slot = pickMatrix[r][rank];
                        const m = made[`${r}_${rank}`];
                        if (!slot && !m) return <td key={rank} className="px-2 py-2 text-center text-xs text-dim">—</td>;
                        const traded = slot && slot.currentOwner !== slot.originalOwner;
                        const place = places[m ? m.rosterId : slot?.currentOwner];
                        return (
                          <td key={rank} className="px-1 py-1.5">
                            <div
                              className={cx('rounded-lg border px-1.5 py-1.5 text-center', m ? 'border-white/10 bg-white/[0.05]' : traded ? 'border-flag/40 bg-flag/10' : 'border-gold/20 bg-gold/[0.05]', (m ? m.rosterId : slot?.currentOwner) === me && 'ring-1 ring-gold/60', place && cx('relative', PLACE_CELL[place]))}
                              title={traded ? `Originally ${getTeamName(slot.originalOwner)}, now ${getTeamName(slot.currentOwner)}` : getTeamName(slot?.currentOwner)}
                            >
                              {place && <Medal place={place} size={14} className="absolute -right-1 -top-1" />}
                              {m ? (
                                <>
                                  <div className="truncate text-[11px] font-bold leading-tight text-chalk">{m.playerName}</div>
                                  <div className="truncate text-[9px] text-muted">{m.position} · {getTeamShort(m.rosterId)}</div>
                                </>
                              ) : (
                                <>
                                  <div className="truncate text-[10px] font-bold leading-tight" style={{ color: teamColors[slot.originalOwner] }}>{getTeamShort(slot.originalOwner)}</div>
                                  {traded && <div className="truncate text-[9px] font-semibold leading-tight" style={{ color: teamColors[slot.currentOwner] }}>→ {getTeamShort(slot.currentOwner)}</div>}
                                </>
                              )}
                              <div className="mt-0.5 text-[9px] text-dim">{r}.{String(rank).padStart(2, '0')}</div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <>
          <p className="text-sm text-sky">{selectedYear} picks show the round only. Slots are set after next season.</p>
          <FutureYearRoundView teams={teams} teamAssets={teamAssets} selectedYear={selectedYear} teamColors={teamColors} getTeamShort={getTeamShort} getTeamName={getTeamName} />
        </>
      )}

      {/* Picks by team */}
      <Card>
        <div className="px-4 pb-2 pt-4 font-display text-xl font-bold text-chalk">{selectedYear} picks by team</div>
        <div className="divide-y divide-white/[0.05]">
          {teams.map(team => {
            const picks = (teamAssets[team.rosterId]?.picks || [])
              .filter(p => p.year === selectedYear)
              .sort((a, b) => a.round - b.round || (a.position || 99) - (b.position || 99) || a.originalRosterId - b.originalRosterId);
            return (
              <div key={team.rosterId} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <TeamAvatar team={team} size={30} />
                  <div className="min-w-0 flex-1 truncate text-sm font-semibold text-chalk">{team.teamName}</div>
                  <span className="shrink-0 text-xs text-muted">{picks.length}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1 pl-[42px]">
                  {picks.length === 0 ? <span className="text-xs text-dim">No picks</span> : picks.map(pick => {
                    const traded = pick.originalRosterId !== team.rosterId;
                    return (
                      <span key={pick.id} className={cx('rounded-md border px-2 py-0.5 text-[11px] font-semibold', traded ? 'border-flag/25 bg-flag/10 text-flag' : 'border-sky/20 bg-sky/10 text-sky')} title={traded ? `Originally ${getTeamName(pick.originalRosterId)}'s pick` : 'Own pick'}>
                        {pick.position ? `${pick.round}.${String(pick.position).padStart(2, '0')}` : `R${pick.round}`}{traded ? ` · ${getTeamShort(pick.originalRosterId).split(' ')[0]}` : ''}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </Page>
  );
}
