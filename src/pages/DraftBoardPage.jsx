import React, { useState } from 'react';
import useStore, { ROUNDS, YEARS } from '../store';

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
    <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
      <div className="divide-y divide-[#284636]">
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
  const { teams, teamAssets, draftPositions } = useStore();
  const [selectedYear, setSelectedYear] = useState(YEARS[0]);
  const isCurrentYear = selectedYear === YEARS[0];

  // rank -> original-owner rosterId
  const rankToTeam = {};
  Object.entries(draftPositions).forEach(([rosterId, rank]) => {
    rankToTeam[rank] = Number(rosterId);
  });

  // Build matrix[round][rank] = pick-with-current-owner (or null)
  const pickMatrix = {};
  for (let round = 1; round <= ROUNDS; round++) {
    pickMatrix[round] = {};
    for (let rank = 1; rank <= 12; rank++) pickMatrix[round][rank] = null;
  }

  teams.forEach(team => {
    const assets = teamAssets[team.rosterId];
    if (!assets?.picks) return;
    assets.picks.forEach(pick => {
      if (pick.year !== selectedYear) return;
      if (!pick.position) return; // original owner has no rank yet
      pickMatrix[pick.round][pick.position] = {
        currentOwner: team.rosterId,
        originalOwner: pick.originalRosterId,
        pick,
      };
    });
  });

  const getTeamName = (rosterId) => teams.find(t => t.rosterId === rosterId)?.teamName || '—';
  const getTeamShort = (rosterId) => {
    const t = teams.find(t => t.rosterId === rosterId);
    if (!t) return '—';
    return t.teamName.substring(0, 14);
  };

  const teamColors = {};
  teams.forEach((t, i) => {
    const hues = [180, 30, 280, 120, 0, 210, 50, 330, 160, 90, 260, 20];
    teamColors[t.rosterId] = `hsl(${hues[i % 12]}, 60%, 55%)`;
  });

  const anyAssigned = Object.keys(draftPositions).length > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-2xl font-black text-white" style={{ fontFamily: "'Big Shoulders Display', sans-serif", letterSpacing: '0.05em' }}>
            DRAFT BOARD
          </h1>
          <p className="text-[#a3b8ab] text-xs sm:text-sm">Every pick · every round · {anyAssigned ? 'traded picks highlighted' : 'awaiting draft positions'}</p>
        </div>
        <div className="flex gap-1 p-1 bg-[#11231a] rounded-xl border border-[#284636]">
          {YEARS.map(y => (
            <button
              key={y}
              onClick={() => setSelectedYear(y)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                selectedYear === y ? 'bg-[#183026] text-white' : 'text-[#a3b8ab] hover:text-white'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {!anyAssigned && isCurrentYear ? (
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl px-5 py-12 text-center">
          <div className="text-3xl mb-2">📋</div>
          <div className="text-sm text-[#a3b8ab]">The commissioner needs to assign draft positions first.</div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="flex items-center gap-1.5 text-[#a3b8ab]">
              <span className="w-3 h-3 rounded bg-[#e3a83d]"></span>
              Original owner
            </span>
            <span className="flex items-center gap-1.5 text-[#a3b8ab]">
              <span className="w-3 h-3 rounded bg-[#ff7a45]"></span>
              Traded pick
            </span>
            <span className="text-[#6f8a7b] italic">Format: <span className="text-white">Original</span> [→ <span className="text-[#ff7a45]">Current</span>]</span>
            {!isCurrentYear && (
              <span className="text-[#7ec3ea] italic">
                · {selectedYear} picks show round only (slots assigned after next season)
              </span>
            )}
          </div>

          {isCurrentYear ? (
          <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
            {/* Mobile hint: the table scrolls horizontally — important
                so users know to swipe instead of pinch-zooming. */}
            <div className="md:hidden px-4 py-2 text-[11px] text-[#a3b8ab] border-b border-[#284636] bg-[#0c1a13]/50">
              ← swipe the board sideways to see all 12 picks →
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[#284636] bg-[#0c1a13]">
                    <th className="sticky left-0 bg-[#0c1a13] px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-[#a3b8ab] border-r border-[#284636] w-12">
                      Rd
                    </th>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(pos => (
                      <th key={pos} className="px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-[#a3b8ab] min-w-[110px]">
                        <div>Pick {pos}</div>
                        <div className="text-[#6f8a7b] font-normal truncate" style={{fontSize:'9px'}}>
                          {rankToTeam[pos] ? getTeamShort(rankToTeam[pos]) : '—'}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#284636]">
                  {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(round => (
                    <tr key={round} className="hover:bg-[#183026]/50">
                      <td className="sticky left-0 bg-[#11231a] px-3 py-2.5 text-center text-xs font-bold text-white border-r border-[#284636]">
                        {round}
                      </td>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map(rank => {
                        const slot = pickMatrix[round][rank];
                        if (!slot) {
                          return (
                            <td key={rank} className="px-2 py-2 text-center">
                              <div className="text-xs text-[#6f8a7b]">—</div>
                            </td>
                          );
                        }
                        const wasTraded = slot.currentOwner !== slot.originalOwner;
                        const origColor = teamColors[slot.originalOwner];
                        const newColor = teamColors[slot.currentOwner];
                        return (
                          <td key={rank} className="px-1 py-2">
                            <div
                              className={`rounded-lg px-1.5 py-1.5 text-center border transition-all ${
                                wasTraded ? 'border-[#ff7a45]/40 bg-[#ff7a45]/10' : 'border-[#e3a83d]/20 bg-[#e3a83d]/5'
                              }`}
                              title={wasTraded
                                ? `${round}.${String(rank).padStart(2, '0')} — Originally ${getTeamName(slot.originalOwner)}, now owned by ${getTeamName(slot.currentOwner)}`
                                : `${round}.${String(rank).padStart(2, '0')} — ${getTeamName(slot.currentOwner)}`}
                            >
                              <div
                                className="text-[10px] font-bold truncate leading-tight"
                                style={{ color: origColor }}
                              >
                                {getTeamShort(slot.originalOwner)}
                              </div>
                              {wasTraded && (
                                <div className="text-[9px] font-semibold truncate leading-tight" style={{ color: newColor }}>
                                  [→ {getTeamShort(slot.currentOwner)}]
                                </div>
                              )}
                              <div className="text-[9px] text-[#a3b8ab] mt-0.5">
                                {round}.{String(rank).padStart(2, '0')}
                              </div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          ) : (
            <FutureYearRoundView
              teams={teams}
              teamAssets={teamAssets}
              selectedYear={selectedYear}
              teamColors={teamColors}
              getTeamShort={getTeamShort}
              getTeamName={getTeamName}
            />
          )}

          {/* Per-team pick counts */}
          <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#284636]">
              <h2 className="font-semibold text-white text-sm">{selectedYear} Picks by Team</h2>
            </div>
            <div className="divide-y divide-[#284636]">
              {teams.map(team => {
                const assets = teamAssets[team.rosterId];
                const picks = (assets?.picks || [])
                  .filter(p => p.year === selectedYear)
                  .sort((a, b) =>
                    a.round - b.round ||
                    (a.position || 99) - (b.position || 99) ||
                    a.originalRosterId - b.originalRosterId
                  );
                return (
                  <div key={team.rosterId} className="px-3 sm:px-5 py-3">
                    {/* Top row: avatar, team, count. Always one line. */}
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#183026] border border-[#284636] flex items-center justify-center shrink-0">
                        {team.avatar
                          ? <img src={team.avatar} alt="" className="w-full h-full object-cover rounded-lg" />
                          : <span className="text-xs font-bold text-[#e3a83d]">{team.displayName[0]?.toUpperCase()}</span>
                        }
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-white truncate">{team.teamName}</div>
                        <div className="text-[10px] text-[#6f8a7b]">Rank {draftPositions[team.rosterId] || '—'}</div>
                      </div>
                      <span className="text-xs text-[#a3b8ab] shrink-0">{picks.length} pick{picks.length === 1 ? '' : 's'}</span>
                    </div>
                    {/* Pick pills wrap underneath — no fixed column width to fight with the viewport. */}
                    <div className="flex flex-wrap gap-1 mt-2 pl-11">
                      {picks.length === 0 ? (
                        <span className="text-xs text-[#6f8a7b]">No picks</span>
                      ) : (
                        picks.map(pick => {
                          const isTraded = pick.originalRosterId !== team.rosterId;
                          const origTeam = isTraded ? getTeamShort(pick.originalRosterId) : null;
                          return (
                            <span
                              key={pick.id}
                              className={`text-[11px] px-2 py-0.5 rounded border font-medium ${
                                isTraded
                                  ? 'bg-[#ff7a45]/10 text-[#ff7a45] border-[#ff7a45]/20'
                                  : 'bg-[#7ec3ea]/10 text-[#7ec3ea] border-[#7ec3ea]/20'
                              }`}
                              title={isTraded
                                ? `Originally ${getTeamName(pick.originalRosterId)}'s pick`
                                : 'Original pick'}
                            >
                              {pick.label}{isTraded && origTeam ? ` [${origTeam}]` : ''}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
