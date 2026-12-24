import React, { useMemo, useState } from 'react';
import useStore, {
  YEARS, ROUNDS, projectDraftOrder,
  testDiscordWebhook, sendTestTradeAlert,
} from '../store';
import { downloadCsv, buildDraftRecapCsv, buildLeagueRosterCsv } from '../utils/csv';
import { posPill } from '../utils/posColors';
import { draftRank } from '../utils/draftRank';
import { usePodium } from '../utils/podium';
import { Card, Medal, Button, Badge, TeamAvatar, cx, ask, toast } from '../components/ui';
import { useAutoOnExpire, useDraftClock } from '../hooks/useDraftClock';
import { usePickFlash } from '../hooks/usePickFlash';
import BigBoard from '../components/BigBoard';
import PickFlash, { LastPickCard } from '../components/PickFlash';
import { TimeoutBanner, TimeoutButton } from '../components/TradeTimeout';

export default function DraftRoomPage() {
  const { byRoster: places } = usePodium();
  const {
    currentUser,
    teams,
    draftPositions,
    playerDB,
    keepers,
    bonusPlayers,
    teamAssets,
    draftState,
    draftOrder,
    setDraftMode,
    makeDraftPick,
    autoPickBPA,
    undoLastDraftPick,
    resetDraft,
    resetPickClock,
  } = useStore();

  const isCommish = !!currentUser?.isCommissioner;
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const { flash, dismissFlash } = usePickFlash();

  const picksCount = (draftState.picks || []).length;
  const totalPicks = draftOrder.length;
  // Project the order so any slot whose owner already hit the roster cap is
  // tagged 'skipped' — the on-the-clock slot is the next 'pending' entry,
  // which jumps over any full team. This keeps the cap enforcement and the
  // grey-out UI in lockstep: the same projection drives both.
  const projection = useMemo(
    () => projectDraftOrder(draftOrder, draftState.picks || [], keepers, teams, bonusPlayers),
    [draftOrder, draftState.picks, keepers, teams, bonusPlayers]
  );
  // Picks the live draft will actually run = made + pending (excludes
  // 'skipped' slots, which are bypassed because the owner already hit the
  // 17-roster cap). Used for the "made / scheduled" status line so the
  // counter reflects what's actually going to happen, not a never-reached
  // theoretical max.
  const scheduledPicks = useMemo(
    () => projection.filter(s => s.status !== 'skipped').length,
    [projection]
  );
  const currentSlot = projection.find(s => s.status === 'pending') || null;
  const currentTeam = currentSlot ? teams.find(t => t.rosterId === currentSlot.currentRosterId) : null;
  const originalTeam = currentSlot && currentSlot.originalRosterId !== currentSlot.currentRosterId
    ? teams.find(t => t.rosterId === currentSlot.originalRosterId)
    : null;
  const clock = useDraftClock();
  const { clockSecs, timerDanger, timerExpired, pauseActive } = clock;

  // The 0:00 auto-pick and the fresh clock after a roster-cap skip run in
  // <DraftAutopilot /> (app shell), so they keep working on any page,
  // including the draft board's TV mode. This page just shows the setting.
  const [autoOnExpire, toggleAutoOnExpire] = useAutoOnExpire();

  // Players already off the board (drafted or kept) — excluded from picker
  const takenIds = useMemo(() => {
    const s = new Set();
    (draftState.picks || []).forEach(p => s.add(p.playerId));
    Object.values(keepers).forEach(arr => (arr || []).forEach(id => s.add(id)));
    return s;
  }, [draftState.picks, keepers]);

  const availablePlayers = useMemo(() => {
    const q = search.toLowerCase().trim();
    return Object.entries(playerDB || {})
      .filter(([id, p]) =>
        p && p.position && p.status !== 'Retired' && !takenIds.has(id)
      )
      .map(([id, p]) => ({
        id,
        name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
        position: p.position,
        team: p.team,
        adp: draftRank(p),
      }))
      .filter(p => posFilter === 'ALL' || p.position === posFilter)
      .filter(p => !q || p.name.toLowerCase().includes(q) || (p.team || '').toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.adp == null && b.adp == null) return a.name.localeCompare(b.name);
        if (a.adp == null) return 1;
        if (b.adp == null) return -1;
        return a.adp - b.adp;
      })
      .slice(0, 300);
  }, [playerDB, takenIds, search, posFilter]);

  const handleCommishPick = async (playerId) => {
    if (!currentSlot) return;
    const r = await makeDraftPick({ rosterId: currentSlot.currentRosterId, playerId, expectedPickIndex: currentSlot.pickIndex });
    if (r && !r.success) toast((r.errors || ['Pick rejected']).join('. '), 'red');
    else setSearch('');
  };

  const handleStart = async () => {
    if (totalPicks === 0) {
      toast('Cannot start — draft order is empty. Make sure every team has a draft position assigned.', 'red');
      return;
    }
    await setDraftMode(true, draftState.isTrial);
  };

  const handleStop = async () => {
    await setDraftMode(false, draftState.isTrial);
  };

  const handleToggleTrial = async () => {
    // Flip the trial flag. If draft is mid-progress, warn.
    const question = draftState.isTrial
      ? 'Make this the real draft?\n\nPicks made so far become real. Trial trades are undone.'
      : 'Switch to trial mode?\n\nPicks made so far become trial picks.';
    if (draftState.startedAt && !await ask(question)) return;
    const r = await setDraftMode(draftState.isActive, !draftState.isTrial);
    if (!r?.success) toast(r?.errors?.[0] || 'That didn’t save. Try again.', 'red');
  };

  const handleTestWebhook = async () => {
    const r = await testDiscordWebhook();
    if (r.ok) {
      toast('Discord webhook is working — check the #trade-alerts channel.');
    } else {
      const msg = [
        'Discord webhook failed.',
        r.status ? `HTTP ${r.status}` : null,
        r.error,
        r.detail,
      ].filter(Boolean).join('\n\n');
      toast(msg, 'red');
    }
  };

  // Fires the full Schefter-style trade alert (identical formatting to a
  // real accepted trade) using entirely fake team/player/pick data —
  // nothing in the league state is mutated. Confirm first because this
  // still pings @everyone in the channel.
  const handlePreviewTradeAlert = async () => {
    const ok = await ask(
      'Send a TEST trade alert to the #trade-alerts channel?\n\n' +
      '• Uses fake team/player/pick names (no real league data)\n' +
      '• Will still ping @everyone in the channel\n' +
      '• Lets you preview the exact formatting real trades will use'
    );
    if (!ok) return;
    const r = await sendTestTradeAlert();
    if (r.ok) {
      toast('Test trade alert sent — check the #trade-alerts channel.');
    } else {
      const msg = [
        'Test trade alert failed.',
        r.status ? `HTTP ${r.status}` : null,
        r.error,
        r.detail,
      ].filter(Boolean).join('\n\n');
      toast(msg, 'red');
    }
  };

  const handleDownloadCsv = () => {
    const rows = buildDraftRecapCsv({ teams, draftState, draftOrder, draftPositions });
    if (rows.length <= 1) {
      toast('No picks yet — nothing to export.', 'red');
      return;
    }
    const suffix = draftState.isTrial ? '-TRIAL' : '';
    downloadCsv(`${YEARS[0]}-draft-recap${suffix}.csv`, rows);
  };

  // Full final-roster export — keepers + drafted players + remaining
  // current-year picks + every future-year pick, one column per year.
  // This is what the commissioner wants the instant the draft ends so
  // the league sheet can be updated in one paste.
  const handleDownloadRostersCsv = () => {
    const rows = buildLeagueRosterCsv({
      teams, teamAssets, playerDB, draftState,
      currentYear: YEARS[0],
      years: YEARS,
    });
    const suffix = draftState.isTrial ? '-TRIAL' : '';
    downloadCsv(`league-rosters-${YEARS[0]}${suffix}.csv`, rows);
  };

  const handleResetConfirmed = async () => {
    setConfirmingReset(false);
    const r = await resetDraft();
    if (!r?.success) toast(r?.errors?.[0] || 'The draft wasn’t reset. Try again.', 'red');
  };

  if (!isCommish) {
    return (
      <div className="bg-ink-800 border border-line rounded-2xl px-5 py-12 text-center text-muted">
        The Draft Room is commissioner-only. Managers see their pick tab when the draft is live.
      </div>
    );
  }

  // --- Inputs for <BigBoard>: the new broadcast-style grid ---
  const me = currentUser?.rosterId;
  const rankToTeam = {};
  Object.entries(draftPositions).forEach(([rosterId, rank]) => {
    rankToTeam[rank] = Number(rosterId);
  });
  const pickMatrix = {};
  for (let r = 1; r <= ROUNDS; r++) {
    pickMatrix[r] = {};
    for (let rank = 1; rank <= 12; rank++) pickMatrix[r][rank] = null;
  }
  teams.forEach(team => {
    (teamAssets[team.rosterId]?.picks || []).forEach(pick => {
      if (pick.year !== YEARS[0] || !pick.position) return;
      pickMatrix[pick.round][pick.position] = {
        currentOwner: team.rosterId,
        originalOwner: pick.originalRosterId,
        pick,
      };
    });
  });
  const made = {};
  (draftState.picks || []).forEach(p => { made[`${p.round}_${p.slot}`] = p; });
  const lastPick = (draftState.picks || []).length
    ? (draftState.picks || []).reduce((a, b) => ((b.timestamp || 0) >= (a.timestamp || 0) ? b : a))
    : null;
  const skippedSet = new Set(projection.filter(x => x.status === 'skipped').map(x => `${x.round}_${x.slot}`));
  const teamById = (id) => teams.find(t => t.rosterId === id);
  const shortName = (id) => (teamById(id)?.teamName || '—').substring(0, 14);
  const onClockSlot = currentSlot
    ? { round: currentSlot.round, slot: currentSlot.slot, currentRosterId: currentSlot.currentRosterId, pickIndex: currentSlot.pickIndex }
    : null;
  const boardProps = {
    pickMatrix, made, onClock: onClockSlot, lastPick,
    rankToTeam, teamById, shortName, places, me, skipped: skippedSet,
  };

  return (
    <div className="space-y-6">
      <PickFlash flash={flash} onDismiss={dismissFlash} />

      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display display-slant text-[2.1rem] font-black leading-[0.95] tracking-tight text-chalk md:text-[2.75rem]">Draft room</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
              {draftState.isActive ? (
                <Badge tone="live"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />Live</Badge>
              ) : draftState.endedAt ? (
                <Badge>Complete</Badge>
              ) : (
                <Badge>Not started</Badge>
              )}
              {draftState.isTrial && <Badge tone="sky">Trial mode</Badge>}
              <span className="tabular">{picksCount} of {scheduledPicks} picks made</span>
              {scheduledPicks < totalPicks && <span className="text-dim">{totalPicks - scheduledPicks} skipped for full rosters</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!draftState.isActive ? (
              <Button variant="primary" onClick={handleStart}>Start draft</Button>
            ) : (
              <Button variant="danger" onClick={handleStop}>Pause draft</Button>
            )}
            <Button onClick={handleToggleTrial} className={draftState.isTrial ? 'ring-1 ring-sky/60' : ''}>
              Trial mode {draftState.isTrial ? 'on' : 'off'}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="ghost" onClick={handleDownloadCsv} title="Pick-by-pick recap: one row per team, one column per round">Draft recap CSV</Button>
          <Button size="sm" variant="ghost" onClick={handleDownloadRostersCsv} title="Keepers, drafted players and remaining picks for every team">Rosters CSV</Button>
          <Button size="sm" variant="ghost" onClick={handleTestWebhook}>Test Discord</Button>
          <Button size="sm" variant="ghost" onClick={handlePreviewTradeAlert} title="Sends a sample trade alert to Discord using test names">Preview trade alert</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmingReset(true)} className="text-signal-light">Reset draft</Button>
        </div>
      </header>

      {confirmingReset && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-line border-l-[3px] border-l-signal bg-ink-800 p-4">
          <div className="text-sm text-chalk">
            Wipe every draft pick? {draftState.isTrial ? 'Trial picks and trades will be cleared.' : 'Real picks will be permanently removed.'}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setConfirmingReset(false)}>Cancel</Button>
            <Button size="sm" variant="solidDanger" onClick={handleResetConfirmed}>Wipe all picks</Button>
          </div>
        </div>
      )}

      {/* On the clock: broadcast scorebug */}
      {currentSlot ? (
        <section className={cx('overflow-hidden rounded-panel border bg-ink-800', timerExpired ? 'border-signal' : timerDanger ? 'border-medal/70' : 'border-line')}>
          <div className="flex items-stretch">
            <div className="min-w-0 flex-1 px-5 py-4 md:px-6 md:py-5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-cash">
                <span className="h-2 w-2 animate-pulse rounded-full bg-cash" /> On the clock
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span className={cx('truncate font-display display-slant text-[2rem] font-black leading-none tracking-tight md:text-[2.75rem]', places[currentTeam?.rosterId] === 1 ? 'champ-text' : 'text-chalk')}>
                  {currentTeam?.teamName || '—'}
                </span>
                {places[currentTeam?.rosterId] && <Medal place={places[currentTeam.rosterId]} size={30} />}
              </div>
              <div className="mt-2 text-[13px] text-muted">
                <span className="tabular">Pick {currentSlot.round}.{String(currentSlot.slot).padStart(2, '0')}</span>
                <span className="px-1.5 text-dim">/</span>
                <span className="tabular">#{currentSlot.pickIndex + 1} overall</span>
                {originalTeam && <span className="ml-2 font-semibold text-signal-light">via {originalTeam.teamName}</span>}
              </div>
            </div>
            <div className={cx('relative flex w-36 shrink-0 flex-col items-center justify-center md:w-56', pauseActive ? 'bg-sky' : timerExpired ? 'bg-signal' : timerDanger ? 'bg-medal' : 'bg-cash')}>
              <span className="absolute inset-y-0 -left-4 w-8 -skew-x-12 bg-ink-800" aria-hidden />
              <div className="pl-3 font-display display-slant text-[40px] font-black leading-none tabular text-ink-950 md:text-[64px]">{clock.label}</div>
              <div className="mt-1 pl-3 text-[11px] font-semibold text-ink-950/70">{pauseActive ? 'Clock stopped' : `${clockSecs}s per pick`}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-3">
            <Button size="sm" variant="primary" onClick={() => autoPickBPA()}>Auto-pick now</Button>
            <Button size="sm" onClick={toggleAutoOnExpire} aria-pressed={autoOnExpire} title="When the clock hits 0:00, pick from that team's queue, then best available" className={autoOnExpire ? 'ring-1 ring-sky/60' : ''}>
              Auto-pick at 0:00: {autoOnExpire ? 'on' : 'off'}
            </Button>
            <Button size="sm" onClick={resetPickClock}>Reset clock</Button>
            <Button size="sm" onClick={undoLastDraftPick} disabled={picksCount === 0}>Undo last pick</Button>
            <TimeoutButton size="sm" rosterId={currentSlot.currentRosterId} clock={clock} />
          </div>
        </section>
      ) : draftState.endedAt ? (
        <div className="rounded-panel border border-cash/30 bg-ink-800 p-6 text-center">
          <div className="text-xl font-black text-chalk">Draft complete</div>
          <div className="text-xs text-muted mt-1">Download the CSV to share with the league.</div>
        </div>
      ) : (
        <div className="rounded-panel border border-line bg-ink-800 p-6 text-center text-muted text-sm">
          {totalPicks === 0
            ? 'Assign every team a draft position on the Commissioner page first.'
            : 'Ready — click Start Draft to go live.'}
        </div>
      )}

      <TimeoutBanner clock={clock} />
      <LastPickCard flash={flash} />

      {/* Commissioner can pick on behalf (useful for in-person draft when a
          manager is away from a device). */}
      {currentSlot && draftState.isActive && (
        <div className="overflow-hidden rounded-panel border border-line bg-ink-800">
          <div className="px-5 py-3 border-b border-line flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-semibold text-chalk text-sm">Make pick for {currentTeam?.teamName}</h2>
            <div className="flex gap-1.5 flex-wrap">
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search..."
                className="bg-ink-700 border border-line rounded-lg px-3 py-1 text-xs text-chalk focus:outline-none focus:border-cash"
              />
              {['ALL', 'QB', 'RB', 'WR', 'TE', 'K', 'DL', 'LB', 'DB'].map(p => (
                <button
                  key={p}
                  onClick={() => setPosFilter(p)}
                  className={`px-2 py-1 rounded text-[10px] font-semibold ${
                    posFilter === p ? 'bg-cash text-black' : 'bg-ink-700 text-muted'
                  }`}
                >{p}</button>
              ))}
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-line">
            {availablePlayers.length === 0 ? (
              <div className="px-5 py-6 text-center text-dim text-sm">No players found</div>
            ) : availablePlayers.map(p => (
              <button
                key={p.id}
                onClick={() => handleCommishPick(p.id)}
                className="w-full px-5 py-2 flex items-center gap-3 hover:bg-ink-700 text-left"
              >
                <span className="text-[10px] font-bold text-dim w-10 text-right">#{p.adp || '—'}</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border w-9 text-center ${posPill(p.position)}`}>
                  {p.position}
                </span>
                <span className="flex-1 text-sm text-chalk truncate">{p.name}</span>
                <span className="text-xs text-muted w-10 text-right">{p.team || 'FA'}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full draft board — broadcast-style 12-column grid (same layout
          as the Board tab). Each column is a team; cells fill in as
          picks land, with position color, traded-pick marker, and the
          highlight on the newest pick. */}
      <Card>
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
          <h2 className="font-display display-slant text-xl font-bold text-chalk">Draft board</h2>
          <div className="text-[10px] text-dim">Linear · Rounds 1-4: 120s · 5-{ROUNDS}: 60s</div>
        </div>
        <div className="px-3 pb-3">
          <BigBoard mode="page" follow={false} {...boardProps} />
        </div>
      </Card>

      {/* Picks by team — quick lookup of what's left for each manager. */}
      <Card>
        <div className="px-4 pb-2 pt-4 font-display text-xl font-bold text-chalk">{YEARS[0]} picks by team</div>
        <div className="divide-y divide-line">
          {teams.map(team => {
            const picks = (teamAssets[team.rosterId]?.picks || [])
              .filter(p => p.year === YEARS[0])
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
                    const originalTeam = traded ? teams.find(t => t.rosterId === pick.originalRosterId) : null;
                    return (
                      <span key={pick.id} className={cx('rounded-md border px-2 py-0.5 text-[11px] font-semibold', traded ? 'border-signal/25 bg-signal/10 text-signal' : 'border-sky/20 bg-sky/10 text-sky')} title={traded ? `Originally ${originalTeam?.teamName || 'another team'}'s pick` : 'Own pick'}>
                        {pick.position ? `${pick.round}.${String(pick.position).padStart(2, '0')}` : `R${pick.round}`}{traded ? ` · ${(originalTeam?.teamName || '').split(' ')[0]}` : ''}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

    </div>
  );
}
