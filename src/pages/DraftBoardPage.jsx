import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore, { ROUNDS, YEARS, projectDraftOrder } from '../store';
import { Page, Card, Segmented, PlayerAvatar, PosChip, TeamAvatar, EmptyState, Medal, Button, cx } from '../components/ui';
import BigBoard from '../components/BigBoard';
import { LEAGUE_NAME } from '../season';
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
    <div className="rounded-2xl border border-line bg-ink-800 overflow-hidden">
      <div className="divide-y divide-line">
        {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(round => (
          <div key={round} className="px-5 py-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg bg-ink-700 border border-line flex items-center justify-center">
                <span className="text-base font-black text-chalk">{round}</span>
              </div>
              <div className="text-xs font-semibold text-muted">
                Round {round}
              </div>
              <span className="text-[10px] text-dim ml-auto">
                {picksByRound[round].length} picks
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {picksByRound[round].map((p, i) => (
                <div
                  key={i}
                  className={`rounded-lg px-2 py-2 text-center border ${
                    p.wasTraded
                      ? 'border-signal/40 bg-signal/10'
                      : 'border-cash/20 bg-cash/5'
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
                  <div className="text-[9px] text-muted mt-0.5">R{round}</div>
                </div>
              ))}
              {picksByRound[round].length === 0 && (
                <div className="col-span-full text-xs text-dim italic">No picks</div>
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
  const { teams, teamAssets, draftPositions, draftState, currentUser, draftOrder, keepers, bonusPlayers } = useStore();
  const [selectedYear, setSelectedYear] = useState(YEARS[0]);
  const [tvMode, setTvMode] = useState(false);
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

  const teamById = useCallback(id => teams.find(t => t.rosterId === id), [teams]);
  const getTeamName = id => teamById(id)?.teamName || '—';
  const getTeamShort = useCallback(id => (teamById(id)?.teamName || '—').substring(0, 14), [teamById]);

  // Who's on the clock and which slots get skipped (roster cap), same as the draft room.
  const projection = useMemo(
    () => projectDraftOrder(draftOrder, draftState?.picks || [], keepers, teams, bonusPlayers),
    [draftOrder, draftState?.picks, keepers, teams, bonusPlayers]
  );
  const onClock = draftState?.isActive || (draftState?.picks || []).length ? projection.find(x => x.status === 'pending') || null : null;
  const skipped = useMemo(() => new Set(projection.filter(x => x.status === 'skipped').map(x => `${x.round}_${x.slot}`)), [projection]);
  const lastPick = useMemo(() => {
    const ps = draftState?.picks || [];
    return ps.length ? ps.reduce((a, b) => ((b.timestamp || 0) >= (a.timestamp || 0) ? b : a)) : null;
  }, [draftState?.picks]);

  // TV mode: full screen, Esc to leave.
  const openTv = () => {
    setTvMode(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const closeTv = useCallback(() => {
    setTvMode(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    if (!tvMode) return;
    const onKey = e => { if (e.key === 'Escape') closeTv(); };
    const onFs = () => { if (!document.fullscreenElement) setTvMode(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      document.body.style.overflow = '';
    };
  }, [tvMode, closeTv]);
  const boardProps = { pickMatrix, made, onClock, lastPick, rankToTeam, teamById, shortName: getTeamShort, places, me, skipped };

  const teamColors = {};
  teams.forEach((t, i) => {
    const hues = [180, 30, 280, 120, 0, 210, 50, 330, 160, 90, 260, 20];
    teamColors[t.rosterId] = `hsl(${hues[i % 12]}, 60%, 62%)`;
  });

  const anyAssigned = Object.keys(draftPositions).length > 0;
  const madeCount = Object.keys(made).length;

  return (
    <Page
      title="Draft board"
      subtitle={anyAssigned ? `${madeCount ? `${madeCount} picks made. ` : ''}Each column is a team. Traded picks say who they went to.` : 'Waiting on draft slots.'}
      actions={isCurrentYear && anyAssigned ? <Button variant="secondary" size="sm" className="hidden md:inline-flex" onClick={openTv}>TV mode</Button> : null}
    >
      <Segmented className="max-w-xs" value={selectedYear} onChange={setSelectedYear} options={YEARS.map(y => ({ value: y, label: String(y) }))} />

      {!anyAssigned && isCurrentYear ? (
        <Card><EmptyState title="No draft order yet">The commissioner sets draft slots (and runs the lottery) first.</EmptyState></Card>
      ) : isCurrentYear ? (
        <>
          {/* Phone: one round at a time */}
          <div className="md:hidden">
            <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 no-scrollbar">
              {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(r => (
                <button key={r} onClick={() => setRound(r)} className={cx('h-9 min-w-[2.75rem] shrink-0 rounded-full px-3 text-sm font-bold', round === r ? 'bg-chalk text-ink-900' : 'bg-ink-700 text-muted')}>
                  R{r}
                </button>
              ))}
            </div>
            <Card className="overflow-hidden">
              <div className="divide-y divide-line">
                {Array.from({ length: 12 }, (_, i) => i + 1).map(rank => {
                  const slot = pickMatrix[round][rank];
                  const m = made[`${round}_${rank}`];
                  const traded = slot && slot.currentOwner !== slot.originalOwner;
                  const owner = m ? m.rosterId : slot?.currentOwner;
                  const mine = owner === me;
                  const place = places[owner];
                  return (
                    <div key={rank} className={cx('flex min-h-[60px] items-center gap-3 px-4 py-2', mine && 'bg-cash/[0.07]', place && PLACE_CELL[place])}>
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
                            <div className={cx('truncate text-[15px] font-semibold', mine ? 'text-cash' : 'text-chalk')}>{getTeamName(slot.currentOwner)}</div>
                            {traded && <div className="truncate text-xs font-semibold text-signal">via {getTeamName(slot.originalOwner)}</div>}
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

          {/* Laptop / desktop: the whole round fits across, no sideways scrolling */}
          <div className="hidden md:block">
            <BigBoard mode="page" {...boardProps} />
            <PosKey className="mt-3" />
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-sky">{selectedYear} picks show the round only. Slots are set after next season.</p>
          <FutureYearRoundView teams={teams} teamAssets={teamAssets} selectedYear={selectedYear} teamColors={teamColors} getTeamShort={getTeamShort} getTeamName={getTeamName} />
        </>
      )}

      {tvMode && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-ink-950 px-[1vw] pb-[1vh] pt-[1.2vh]" role="dialog" aria-label="Draft board, TV mode">
          <div className="mb-[1vh] flex items-center gap-[1.5vw]">
            <div className="shrink-0 whitespace-nowrap font-display display-slant text-[min(1.7vw,3vh)] font-black leading-none text-chalk">{LEAGUE_NAME}</div>
            {onClock ? (
              <div className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-cash px-4 py-1.5 text-[min(1.05vw,1.9vh)] font-black text-ink-950">
                <span className="h-2 w-2 animate-pulse rounded-full bg-ink-950" />
                {onClock.round}.{String(onClock.slot).padStart(2, '0')} on the clock: {getTeamName(onClock.currentRosterId)}
              </div>
            ) : draftState?.endedAt ? (
              <div className="rounded-full bg-medal px-4 py-1.5 text-[min(1.05vw,1.9vh)] font-black text-ink-950">Draft complete</div>
            ) : null}
            {lastPick && (
              <div className="min-w-0 flex-1 truncate text-[min(1.05vw,1.9vh)] text-muted">
                Last pick: <span className="font-bold text-chalk">{lastPick.playerName}</span> ({lastPick.position}) to <span className="font-bold text-chalk">{getTeamName(lastPick.rosterId)}</span>
              </div>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-3">
              <PosKey className="hidden flex-nowrap xl:flex" />
              <Button variant="secondary" size="sm" onClick={closeTv}>Exit</Button>
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <BigBoard mode="tv" {...boardProps} />
          </div>
        </div>
      )}

      {/* Picks by team */}
      <Card>
        <div className="px-4 pb-2 pt-4 font-display text-xl font-bold text-chalk">{selectedYear} picks by team</div>
        <div className="divide-y divide-line">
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
                      <span key={pick.id} className={cx('rounded-md border px-2 py-0.5 text-[11px] font-semibold', traded ? 'border-signal/25 bg-signal/10 text-signal' : 'border-sky/20 bg-sky/10 text-sky')} title={traded ? `Originally ${getTeamName(pick.originalRosterId)}'s pick` : 'Own pick'}>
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

const KEY = ['QB', 'RB', 'WR', 'TE', 'K', 'DL', 'LB', 'DB'];
function PosKey({ className }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-1', className)}>
      {KEY.map(pos => <PosChip key={pos} pos={pos} className="h-5 min-w-[2rem] text-[10px]" />)}
    </div>
  );
}
