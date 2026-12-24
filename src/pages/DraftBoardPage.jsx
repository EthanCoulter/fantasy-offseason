import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useStore, { ROUNDS, YEARS, projectDraftOrder } from '../store';
import { Page, Card, Segmented, PlayerAvatar, PosChip, TeamAvatar, EmptyState, Medal, Button, cx, ask, toast } from '../components/ui';
import BigBoard from '../components/BigBoard';
import { useDraftClock, useAutoOnExpire } from '../hooks/useDraftClock';
import { LEAGUE_NAME } from '../season';
import { usePodium, PLACE_CELL } from '../utils/podium';
import { posPill } from '../utils/posColors';
import { MEME_TIER_STYLES } from '../utils/memePicks';

const DRAFT_SOUND_URL = '/draft-pick.mp3';
// Sound plays only for early-round picks — later rounds fire too fast
// and the alert becomes noise.
const SOUND_ROUNDS = new Set([1, 2, 3]);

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
  const { teams, teamAssets, draftPositions, draftState, currentUser, draftOrder, keepers, bonusPlayers,
    setDraftMode, autoPickBPA, resetPickClock, undoLastDraftPick, memePicks } = useStore();
  const isCommish = !!currentUser?.isCommissioner;
  const clock = useDraftClock();
  const [autoOnExpire, toggleAutoOnExpire] = useAutoOnExpire();
  const startDraft = () => {
    if (!draftOrder.length) { toast('Set the draft order first.', 'red'); return; }
    setDraftMode(true, draftState.isTrial);
  };
  const undoPick = async () => {
    const ps = draftState?.picks || [];
    const last = ps[ps.length - 1];
    if (last && await ask(`Undo the last pick?\n\n${last.playerName} goes back on the board and ${getTeamName(last.rosterId)} is on the clock again.`, { confirmLabel: 'Undo pick', danger: true })) undoLastDraftPick();
  };
  const [selectedYear, setSelectedYear] = useState(YEARS[0]);
  const [tvMode, setTvMode] = useState(false);
  const [round, setRound] = useState(1);
  const isCurrentYear = selectedYear === YEARS[0];
  const me = currentUser?.rosterId;

  // Big-flash overlay + sound — matches the Draft Room exactly so this
  // page works as the primary "watch" surface. Ref starts at -1 (not the
  // current picks length) so picks that land while someone is here fire
  // the slam reliably, even if they navigate in mid-draft.
  const [flash, setFlash] = useState(null);
  const lastPickIdxRef = useRef(-1);
  const audioRef = useRef(null);
  useEffect(() => {
    const picks = draftState?.picks || [];
    if (picks.length === 0) { lastPickIdxRef.current = -1; return; }
    const lastIdx = picks.length - 1;
    if (lastIdx <= lastPickIdxRef.current) return;
    const firstLoad = lastPickIdxRef.current === -1 && lastIdx > 0;
    lastPickIdxRef.current = lastIdx;
    const p = picks[lastIdx];
    if (!p) return;
    // Top-3 finishers already carry a podium medal on every cell — the
    // extra flash on every one of their picks reads as noise, so skip
    // both the overlay and the sound for them.
    if (places[p.rosterId]) return;
    const pickerTeam = teams.find(t => t.rosterId === p.rosterId);
    setFlash({
      // Don't slam the overlay for a pick that was already on screen when
      // the page mounted — only fire the big flash for a genuinely new
      // pick landing while someone is watching.
      phase: firstLoad ? null : 'big',
      pickIndex: p.pickIndex, round: p.round, slot: p.slot,
      team: pickerTeam?.teamName || 'Unknown',
      player: p.playerName, playerId: p.playerId, pos: p.position, nflTeam: p.nflTeam,
    });
    if (!firstLoad && audioRef.current && SOUND_ROUNDS.has(p.round)) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  }, [draftState?.picks, teams, places]);
  // Big → dismiss after 5s. Board doesn't carry a small inline card —
  // the grid itself highlights the just-picked cell via board-just-picked.
  const flashBigPickId = flash && flash.phase === 'big' ? flash.pickIndex : null;
  useEffect(() => {
    if (flashBigPickId == null) return;
    const to = setTimeout(() => setFlash(f => (f && f.pickIndex === flashBigPickId ? null : f)), 5000);
    return () => clearTimeout(to);
  }, [flashBigPickId]);
  const dismissFlash = () => setFlash(null);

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

  // Big-flash overlay: same slam the room/pick pages use. Meme styling
  // swaps in for players in the league's meme map, in both real and
  // trial drafts (trial runs are where people most want to see which
  // players got meme-tagged this year).
  const flashOverlay = flash && flash.phase === 'big' && (() => {
    const meme = memePicks?.[flash.playerId];
    const styles = meme ? MEME_TIER_STYLES[meme.tier] : null;
    const borderCls = styles?.border || 'border-cash/50';
    const accentCls = styles?.accent || 'text-cash';
    const glowCls = styles?.glow || 'shadow-cash/30';
    const gradientCls = styles?.gradient || 'from-ink-900 via-ink-800 to-ink-900';
    const chipCls = styles?.chip || '';
    return (
      <div
        className="fixed inset-0 z-[90] flex cursor-pointer items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        onClick={dismissFlash}
        role="button"
        aria-label="Dismiss pick announcement"
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); dismissFlash(); }}
          className="absolute top-4 right-4 z-20 rounded-xl bg-signal px-4 py-2 text-sm font-bold text-chalk shadow-lg shadow-red-500/40"
          aria-label="Close"
        >
          ✕ Close
        </button>
        <div className="w-full max-w-5xl animate-pick-slam">
          <div className={cx('relative overflow-hidden rounded-3xl border-2 bg-gradient-to-br animate-pick-pulse', borderCls, gradientCls)}>
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute top-0 bottom-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-pick-shine" />
            </div>
            <div className="relative flex flex-col items-center gap-6 p-8 text-center md:flex-row md:p-12 md:text-left">
              <div className="relative shrink-0">
                <div className={cx('h-48 w-48 overflow-hidden rounded-full border-4 bg-ink-700 shadow-2xl md:h-64 md:w-64', borderCls, glowCls)}>
                  {flash.playerId && <img src={`https://sleepercdn.com/content/nfl/players/${flash.playerId}.jpg`} alt={flash.player} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                </div>
                <div className={cx('absolute -bottom-2 -right-2 rounded-lg border-2 px-3 py-1 text-sm font-black', posPill(flash.pos))}>{flash.pos}</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className={cx('mb-1 text-sm font-bold', accentCls)}>
                  {meme ? meme.title : 'The pick is in'} <span className="font-semibold text-muted">/ Pick {flash.round}.{String(flash.slot).padStart(2, '0')}, #{flash.pickIndex + 1} overall</span>
                </div>
                <div className="mb-2 font-display display-slant text-3xl font-black text-muted md:text-4xl">{flash.team}</div>
                <div className="text-5xl font-black leading-tight text-chalk md:text-7xl">{flash.player}</div>
                {flash.nflTeam && <div className="mt-3 text-xl font-semibold text-muted">{flash.nflTeam}</div>}
                {meme && (
                  <div className="mt-5 flex flex-col items-center gap-2 md:items-start">
                    <div className={cx('inline-block rounded-lg px-3 py-1 text-xs font-bold tracking-wide', chipCls)}>{meme.stat}</div>
                    <div className="max-w-2xl text-base font-medium text-chalk/90 md:text-lg">{meme.message}</div>
                  </div>
                )}
              </div>
            </div>
            <div className="relative border-t border-line bg-ink-850 px-6 py-3 text-center text-xs text-muted">Auto-closes in 5 seconds · tap anywhere to dismiss</div>
          </div>
        </div>
      </div>
    );
  })();

  // Commissioner-only live-draft controls — mirrors the draft room so
  // this page can double as the commissioner's live-draft console. Only
  // shows while the current year is in view and the draft is actually
  // in play (started, not ended).
  const showCommishControls = isCommish && isCurrentYear && (draftState?.isActive || draftState?.startedAt) && !draftState?.endedAt;
  const anyPicksMade = (draftState?.picks || []).length > 0;
  const commishControls = showCommishControls && (
    <Card className="flex flex-wrap items-center gap-2 p-3">
      <span className="mr-auto text-xs font-bold uppercase tracking-wide text-muted">
        Commissioner {draftState?.isTrial && <span className="ml-1 rounded-full bg-sky/15 px-2 py-0.5 text-sky">Trial</span>}
      </span>
      {draftState?.isActive
        ? <Button size="sm" variant="secondary" onClick={() => setDraftMode(false, draftState.isTrial)}>Pause</Button>
        : <Button size="sm" variant="primary" onClick={startDraft}>{draftState?.startedAt ? 'Resume' : 'Start'}</Button>}
      {onClock && <Button size="sm" variant="secondary" onClick={() => autoPickBPA({ expectedPickIndex: onClock.pickIndex })}>Auto-pick now</Button>}
      {onClock && <Button size="sm" variant="secondary" onClick={() => resetPickClock()}>Reset clock</Button>}
      {anyPicksMade && <Button size="sm" variant="secondary" onClick={undoPick}>Undo last</Button>}
    </Card>
  );

  return (
    <Page
      title="Draft board"
      subtitle={anyAssigned ? `${madeCount ? `${madeCount} picks made. ` : ''}Each column is a team. Traded picks say who they went to.` : 'Waiting on draft slots.'}
      actions={isCurrentYear && anyAssigned ? <Button variant="secondary" size="sm" className="hidden md:inline-flex" onClick={openTv}>TV mode</Button> : null}
    >
      <audio ref={audioRef} src={DRAFT_SOUND_URL} preload="auto" />
      {flashOverlay}
      {commishControls}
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
          <div className="mb-[1vh] flex items-stretch gap-[1vw]">
            {/* Scorebug: who's up and the clock, as big as the bar allows */}
            <div className="flex min-w-0 flex-1 items-stretch overflow-hidden rounded-2xl bg-ink-800">
              <div className="flex min-w-0 flex-1 flex-col justify-center px-[1.2vw] py-[0.8vh]">
                <div className="flex items-center gap-2 text-[min(0.95vw,1.7vh)] font-semibold text-muted">
                  <span className="whitespace-nowrap font-display display-slant font-black text-chalk">{LEAGUE_NAME}</span>
                  {onClock && <span className="whitespace-nowrap">Pick {onClock.round}.{String(onClock.slot).padStart(2, '0')} / #{onClock.pickIndex + 1} overall</span>}
                  {draftState?.isTrial && <span className="rounded-full bg-sky/15 px-2 text-sky">Trial</span>}
                </div>
                <div className="truncate font-display display-slant text-[min(2.2vw,4vh)] font-black leading-[1.05] text-chalk">
                  {onClock ? <>{getTeamName(onClock.currentRosterId)} <span className="text-cash">is on the clock</span></> : draftState?.endedAt ? 'Draft complete' : 'Draft not started'}
                </div>
                {lastPick && (
                  <div className="truncate text-[min(1vw,1.8vh)] text-muted">
                    Last pick: <span className="font-bold text-chalk">{lastPick.playerName}</span> ({lastPick.position}) to <span className="font-bold text-chalk">{getTeamName(lastPick.rosterId)}</span>
                  </div>
                )}
              </div>
              {onClock && (
                <div className={cx('relative flex shrink-0 flex-col items-center justify-center px-[2vw]', !clock.running ? 'bg-ink-600' : clock.timerExpired ? 'bg-signal' : clock.timerDanger ? 'bg-medal' : 'bg-cash')}>
                  <span className="absolute inset-y-0 -left-[1vw] w-[2vw] -skew-x-12 bg-ink-800" aria-hidden />
                  <div className={cx('relative font-display display-slant font-black leading-none tabular text-[min(4.6vw,8.2vh)]', clock.running ? 'text-ink-950' : 'text-chalk')} aria-live="off">
                    {clock.label}
                  </div>
                  <div className={cx('relative text-[min(0.8vw,1.4vh)] font-bold', clock.running ? 'text-ink-950/70' : 'text-muted')}>
                    {!clock.running ? 'Paused' : clock.timerExpired ? (autoOnExpire && isCommish ? 'Auto-picking…' : 'Time’s up') : `${clock.clockSecs}s per pick`}
                  </div>
                </div>
              )}
            </div>

            {/* Commissioner controls stay one click away in TV mode */}
            <div className="flex shrink-0 flex-col justify-between gap-[0.6vh]">
              <div className="flex items-center justify-end gap-1.5">
                {isCommish && (
                  draftState?.isActive
                    ? <Button size="sm" variant="secondary" onClick={() => setDraftMode(false, draftState.isTrial)}>Pause draft</Button>
                    : !draftState?.endedAt && <Button size="sm" variant="primary" onClick={startDraft}>{draftState?.startedAt ? 'Resume draft' : 'Start draft'}</Button>
                )}
                <Button size="sm" variant="secondary" onClick={closeTv}>Exit</Button>
              </div>
              {isCommish && onClock && (
                <div className="flex items-center justify-end gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => autoPickBPA({ expectedPickIndex: onClock.pickIndex })}>Auto-pick now</Button>
                  <Button size="sm" variant="secondary" onClick={resetPickClock}>Reset clock</Button>
                  <Button size="sm" variant="secondary" onClick={undoPick} disabled={!(draftState?.picks || []).length}>Undo</Button>
                </div>
              )}
              {isCommish && onClock && (
                <button type="button" onClick={toggleAutoOnExpire} aria-pressed={autoOnExpire} className="self-end text-[12px] font-semibold text-muted hover:text-chalk">
                  Auto-pick at 0:00: <span className={autoOnExpire ? 'text-cash' : 'text-signal-light'}>{autoOnExpire ? 'on' : 'off'}</span>
                </button>
              )}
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
