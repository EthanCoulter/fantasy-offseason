import React, { useState } from 'react';
import useStore, { YEARS } from '../store';
import { downloadCsv, buildLeagueRosterCsv, buildDraftRecapCsv } from '../utils/csv';
import { posPill, posBox } from '../utils/posColors';

// The draft year comes from the league season, not the calendar (the offseason
// for the 2027 draft runs while it is still 2026 on the calendar).
const YEAR = YEARS[0];

export default function LeaguePage() {
  const { teams, getAssets, draftPositions, keepers, teamAssets, playerDB, draftState, draftOrder } = useStore();
  const [expanded, setExpanded] = useState(null);

  const handleDownloadRoster = () => {
    // Pass the full YEARS list so the CSV picks up future-year picks
    // (e.g. 2027) as their own columns — these can move via trade
    // during the live draft and need to be captured alongside the
    // current-year keepers + drafted players.
    const rows = buildLeagueRosterCsv({
      teams, teamAssets, playerDB, draftState,
      currentYear: YEARS[0],
      years: YEARS,
    });
    const suffix = draftState?.isTrial ? '-TRIAL' : '';
    downloadCsv(`league-rosters-${YEARS[0]}${suffix}.csv`, rows);
  };

  const handleDownloadDraft = () => {
    const rows = buildDraftRecapCsv({ teams, draftState, draftOrder });
    if (rows.length <= 1) {
      alert('The draft has not produced any picks yet.');
      return;
    }
    const suffix = draftState?.isTrial ? '-TRIAL' : '';
    downloadCsv(`${YEARS[0]}-draft-recap${suffix}.csv`, rows);
  };

  const draftHasPicks = (draftState?.picks?.length || 0) > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-2xl font-black text-white" style={{ fontFamily: "'Big Shoulders Display', sans-serif", letterSpacing: '0.05em' }}>
            LEAGUE OVERVIEW
          </h1>
          <p className="text-[#a3b8ab] text-xs sm:text-sm">All 12 teams — keepers, picks, and draft positions</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={handleDownloadRoster}
            className="px-3 py-1.5 text-xs font-semibold bg-[#7ec3ea]/20 text-[#7ec3ea] border border-[#7ec3ea]/40 rounded-xl hover:bg-[#7ec3ea]/30 transition-colors"
            title="Keepers + drafted players + remaining current-year picks + future-year picks (e.g. 2027), one column per year"
          >⬇ Rosters CSV</button>
          {draftHasPicks && (
            <button
              onClick={handleDownloadDraft}
              className="px-3 py-1.5 text-xs font-semibold bg-[#e3a83d]/20 text-[#e3a83d] border border-[#e3a83d]/40 rounded-xl hover:bg-[#e3a83d]/30 transition-colors"
            >⬇ Draft Recap CSV</button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {teams.map(team => {
          const assets = getAssets(team.rosterId);
          const pos = draftPositions[team.rosterId];
          const isExpanded = expanded === team.rosterId;
          const keeperCount = (keepers[team.rosterId] || []).length;
          const thisYearPicks = assets.picks?.filter(p => p.year === YEAR) || [];
          const nextYearPicks = assets.picks?.filter(p => p.year === YEAR + 1) || [];

          return (
            <div
              key={team.rosterId}
              className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden"
            >
              {/* Row header */}
              <div
                className="flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 cursor-pointer hover:bg-[#183026] transition-colors"
                onClick={() => setExpanded(isExpanded ? null : team.rosterId)}
              >
                {team.avatar ? (
                  <img src={team.avatar} alt="" className="w-10 h-10 rounded-xl object-cover border border-[#284636] shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-[#183026] border border-[#284636] flex items-center justify-center shrink-0">
                    <span className="text-sm font-black text-[#e3a83d]">{team.displayName[0]?.toUpperCase()}</span>
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-white text-sm">{team.teamName}</div>
                  <div className="text-xs text-[#a3b8ab]">{team.displayName} · {team.wins}W–{team.losses}L</div>
                </div>

                {/* Draft pos badge */}
                <div className="text-center shrink-0">
                  {pos ? (
                    <span className="text-lg font-black text-[#e3a83d]" style={{ fontFamily: "'Big Shoulders Display', sans-serif" }}>{pos}</span>
                  ) : (
                    <span className="text-xs text-[#6f8a7b]">—</span>
                  )}
                  <div className="text-[10px] text-[#6f8a7b] uppercase tracking-wider">pos</div>
                </div>

                {/* Keepers count */}
                <div className="text-center shrink-0 hidden sm:block">
                  <span className={`text-sm font-bold ${keeperCount > 0 ? 'text-white' : 'text-[#6f8a7b]'}`}>{keeperCount}/6</span>
                  <div className="text-[10px] text-[#6f8a7b] uppercase tracking-wider">keepers</div>
                </div>

                {/* Picks count */}
                <div className="text-center shrink-0 hidden sm:block">
                  <span className={`text-sm font-bold ${thisYearPicks.length > 0 ? 'text-[#7ec3ea]' : 'text-[#6f8a7b]'}`}>
                    {thisYearPicks.length}
                  </span>
                  <div className="text-[10px] text-[#6f8a7b] uppercase tracking-wider">{YEAR} picks</div>
                </div>

                <span className={`text-[#a3b8ab] text-sm transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▾</span>
              </div>

              {/* Expanded detail */}
              {isExpanded && (
                <div className="border-t border-[#284636] px-4 sm:px-5 py-4 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 bg-[#0c1a13]/50">
                  {/* Players */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#a3b8ab] mb-2">Keepers ({assets.players?.length || 0})</div>
                    {assets.players?.length > 0 ? (
                      <div className="space-y-1">
                        {assets.players.map(p => (
                          <div key={p.id} className={`flex items-center gap-2 text-sm px-2 py-1 rounded border ${posBox(p.position)}`}>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold w-9 text-center shrink-0 ${posPill(p.position)}`}>{p.position}</span>
                            <span className="text-white">{p.name}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-[#6f8a7b]">None selected</div>
                    )}
                  </div>

                  {/* This year picks */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#a3b8ab] mb-2">{YEAR} Picks ({thisYearPicks.length})</div>
                    {thisYearPicks.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {thisYearPicks.sort((a,b) => a.round - b.round).map(pick => (
                          <span key={pick.id} className="text-xs px-2 py-0.5 rounded bg-[#7ec3ea]/10 text-[#7ec3ea] border border-[#7ec3ea]/20 font-medium">
                            {pick.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-[#6f8a7b]">{pos ? 'All traded away' : 'No position assigned'}</div>
                    )}
                  </div>

                  {/* Next year picks */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#a3b8ab] mb-2">{YEAR + 1} Picks ({nextYearPicks.length})</div>
                    {nextYearPicks.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {nextYearPicks.sort((a,b) => a.round - b.round).map(pick => (
                          <span key={pick.id} className="text-xs px-2 py-0.5 rounded bg-[#7ec3ea]/10 text-[#7ec3ea] border border-[#7ec3ea]/20 font-medium">
                            {pick.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-[#6f8a7b]">{pos ? 'All traded away' : 'No position assigned'}</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
