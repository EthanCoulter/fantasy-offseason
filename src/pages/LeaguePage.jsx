import React, { useMemo, useState } from 'react';
import useStore, { YEARS, LOTTERY_SIZE } from '../store';
import { downloadCsv, buildLeagueRosterCsv, buildDraftRecapCsv } from '../utils/csv';
import { Page, Card, Button, PlayerRow, TeamAvatar, Segmented, Badge, cx } from '../components/ui';
import { Podium } from '../components/Celebrate';
import { usePodium, PLACE_COLOR } from '../utils/podium';

// The draft year comes from the league season, not the calendar (the offseason
// for the 2027 draft runs while it is still 2026 on the calendar).
const YEAR = YEARS[0];

export default function LeaguePage() {
  const { teams, getAssets, draftPositions, teamAssets, playerDB, draftState, draftOrder, getMaxKeeperSlots, lottery } = useStore();
  const [expanded, setExpanded] = useState(null);
  const [sort, setSort] = useState('slot');
  const { byRoster: places } = usePodium();

  const handleDownloadRoster = () => {
    const rows = buildLeagueRosterCsv({ teams, teamAssets, playerDB, draftState, currentYear: YEARS[0], years: YEARS });
    const suffix = draftState?.isTrial ? '-TRIAL' : '';
    downloadCsv(`league-rosters-${YEARS[0]}${suffix}.csv`, rows);
  };

  const handleDownloadDraft = () => {
    const rows = buildDraftRecapCsv({ teams, draftState, draftOrder });
    if (rows.length <= 1) { alert('The draft has no picks yet.'); return; }
    const suffix = draftState?.isTrial ? '-TRIAL' : '';
    downloadCsv(`${YEARS[0]}-draft-recap${suffix}.csv`, rows);
  };

  const draftHasPicks = (draftState?.picks?.length || 0) > 0;

  const ordered = useMemo(() => {
    const list = [...teams];
    if (sort === 'slot') list.sort((a, b) => (draftPositions[a.rosterId] || 99) - (draftPositions[b.rosterId] || 99));
    return list; // 'record' = Sleeper order (best record first)
  }, [teams, sort, draftPositions]);

  return (
    <Page
      title="League"
      subtitle="Every team's keepers and picks."
      actions={<Button size="sm" variant="secondary" onClick={handleDownloadRoster}>Rosters CSV</Button>}
    >
      <div className="flex items-center justify-between gap-3">
        <Segmented
          className="w-full max-w-xs"
          value={sort}
          onChange={setSort}
          options={[{ value: 'slot', label: 'Draft order' }, { value: 'record', label: 'Standings' }]}
        />
        {draftHasPicks && <Button size="sm" variant="ghost" onClick={handleDownloadDraft}>Draft recap CSV</Button>}
      </div>

      <Podium />

      {lottery?.results?.length === LOTTERY_SIZE && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-chalk">{YEAR} lottery</h2>
            {lottery.applied ? <Badge tone="sky">In the draft order</Badge> : <Badge tone="gold">Waiting on commish</Badge>}
          </div>
          <div className="space-y-2">
            {lottery.results.map((rid, i) => {
              const team = teams.find(t => t.rosterId === rid);
              return (
                <div key={rid} className="flex items-center gap-3">
                  <span className="w-6 text-center font-display text-xl font-black text-gold">{i + 1}</span>
                  <TeamAvatar team={team} size={28} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-chalk">{team?.teamName}</span>
                  {i === 0 && <span className="text-xs font-bold text-gold">Won the lottery</span>}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="divide-y divide-white/[0.05]">
          {ordered.map((team, idx) => {
            const assets = getAssets(team.rosterId);
            const pos = draftPositions[team.rosterId];
            const open = expanded === team.rosterId;
            const max = getMaxKeeperSlots(team.rosterId);
            const keeperMax = max.offense + max.defense + (max.bonusOffense || 0) + (max.bonusDefense || 0);
            const keeperCount = assets.players?.length || 0;
            const thisYear = (assets.picks || []).filter(p => p.year === YEAR).sort((a, b) => a.round - b.round);
            const nextYear = (assets.picks || []).filter(p => p.year === YEAR + 1).sort((a, b) => a.round - b.round);
            return (
              <div key={team.rosterId}>
                <button
                  onClick={() => setExpanded(open ? null : team.rosterId)}
                  aria-expanded={open}
                  className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03] active:bg-white/[0.05]"
                  style={places[team.rosterId] ? { background: `linear-gradient(90deg, ${PLACE_COLOR[places[team.rosterId]]}1f, transparent 70%)` } : undefined}
                >
                  <div className="w-8 shrink-0 text-center font-display text-2xl font-black leading-none text-gold">
                    {sort === 'slot' ? (pos || '–') : idx + 1}
                  </div>
                  <TeamAvatar team={team} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className={cx('truncate text-[15px] font-semibold', places[team.rosterId] === 1 ? 'champ-text' : 'text-chalk')}>{team.teamName}</div>
                    <div className="mt-0.5 truncate text-xs text-muted">
                      {team.wins}–{team.losses} · {keeperCount}/{keeperMax} keepers · {thisYear.length} picks
                    </div>
                  </div>
                  <svg viewBox="0 0 20 20" className={cx('h-5 w-5 shrink-0 text-dim transition-transform', open && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                {open && (
                  <div className="border-t border-white/[0.05] bg-black/15 pb-3">
                    <div className="px-4 pb-1 pt-3 text-xs font-bold text-muted">Keepers</div>
                    {keeperCount ? (
                      <div className="divide-y divide-white/[0.04]">
                        {assets.players.map(p => <PlayerRow key={p.id} player={p} className="min-h-[52px] py-2" />)}
                      </div>
                    ) : (
                      <div className="px-4 py-2 text-sm text-dim">None set yet</div>
                    )}
                    {[{ y: YEAR, picks: thisYear }, { y: YEAR + 1, picks: nextYear }].map(({ y, picks }) => (
                      <div key={y} className="px-4 pt-3">
                        <div className="mb-1.5 text-xs font-bold text-muted">{y} picks</div>
                        {picks.length ? (
                          <div className="flex flex-wrap gap-1.5">
                            {picks.map(p => (
                              <span key={p.id} className={cx('rounded-lg border px-2 py-1 text-xs font-semibold', p.originalRosterId !== team.rosterId ? 'border-flag/30 bg-flag/10 text-flag' : 'border-sky/25 bg-sky/10 text-sky')}>
                                {p.label}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-sm text-dim">{y === YEAR && !pos ? 'Waiting on draft slots' : 'None'}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </Page>
  );
}
