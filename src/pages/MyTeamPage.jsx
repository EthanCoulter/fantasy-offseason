import React from 'react';
import useStore, { BASE_OFFENSE_KEEPERS, BASE_DEFENSE_KEEPERS, YEARS } from '../store';
import { posPill, posBox } from '../utils/posColors';

// The draft year comes from the league season, not the calendar (the offseason
// for the 2027 draft runs while it is still 2026 on the calendar).
const YEAR = YEARS[0];

export default function MyTeamPage() {
  const { currentUser, teams, getAssets, draftPositions, trades, slotsBurned, getMaxKeeperSlots } = useStore();
  const myRosterId = currentUser?.rosterId;
  const myTeam = teams.find(t => t.rosterId === myRosterId);
  const assets = getAssets(myRosterId);
  const draftPos = draftPositions[myRosterId];
  const burned = slotsBurned[myRosterId] || { offense: 0, defense: 0 };
  const maxSlots = getMaxKeeperSlots(myRosterId);

  const thisYearPicks = assets.picks?.filter(p => p.year === YEAR) || [];
  const nextYearPicks = assets.picks?.filter(p => p.year === YEAR + 1) || [];
  const completedTrades = trades.filter(
    t => (t.fromRosterId === myRosterId || t.toRosterId === myRosterId) && t.status === 'accepted'
  );

  if (!myTeam) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 sm:gap-4">
        {myTeam.avatar ? (
          <img src={myTeam.avatar} alt="" className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-[#284636] shrink-0" />
        ) : (
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#183026] border border-[#284636] flex items-center justify-center shrink-0">
            <span className="text-xl sm:text-2xl font-black text-[#e3a83d]">{myTeam.displayName[0]?.toUpperCase()}</span>
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-black text-white truncate" style={{ fontFamily: "'Big Shoulders Display', sans-serif", letterSpacing: '0.05em' }}>
            {myTeam.teamName}
          </h1>
          <p className="text-[#a3b8ab] text-xs sm:text-sm truncate">{myTeam.displayName} · {myTeam.wins}W–{myTeam.losses}L</p>
        </div>
        {draftPos && (
          <div className="text-center shrink-0">
            <div className="text-2xl sm:text-3xl font-black text-[#e3a83d] leading-none" style={{ fontFamily: "'Big Shoulders Display', sans-serif" }}>{draftPos}</div>
            <div className="text-[10px] sm:text-xs text-[#a3b8ab] uppercase tracking-wider">Draft Pos</div>
          </div>
        )}
      </div>

      {(burned.offense > 0 || burned.defense > 0) && (
        <div className="bg-[#ff7a45]/10 border border-[#ff7a45]/30 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg">🔥</span>
            <span className="text-sm font-semibold text-[#ff7a45]">Burned Keeper Slots</span>
          </div>
          <div className="text-xs text-[#ff7a45]/80 ml-7">
            {burned.offense > 0 && <span>−{burned.offense} offense (max now {maxSlots.offense}/{BASE_OFFENSE_KEEPERS})</span>}
            {burned.offense > 0 && burned.defense > 0 && <span> · </span>}
            {burned.defense > 0 && <span>−{burned.defense} defense (max now {maxSlots.defense}/{BASE_DEFENSE_KEEPERS})</span>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl p-4 text-center">
          <div className="text-2xl font-black text-white">{assets.players?.length || 0}</div>
          <div className="text-xs text-[#a3b8ab] uppercase tracking-wider mt-1">Keepers</div>
        </div>
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl p-4 text-center">
          <div className="text-2xl font-black text-[#7ec3ea]">{thisYearPicks.length}</div>
          <div className="text-xs text-[#a3b8ab] uppercase tracking-wider mt-1">{YEAR} Picks</div>
        </div>
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl p-4 text-center">
          <div className="text-2xl font-black text-[#7ec3ea]">{nextYearPicks.length}</div>
          <div className="text-xs text-[#a3b8ab] uppercase tracking-wider mt-1">{YEAR + 1} Picks</div>
        </div>
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl p-4 text-center">
          <div className="text-2xl font-black text-[#ff7a45]">{completedTrades.length}</div>
          <div className="text-xs text-[#a3b8ab] uppercase tracking-wider mt-1">Trades</div>
        </div>
      </div>

      <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-[#284636]">
          <h2 className="font-semibold text-white">Keeper Players</h2>
        </div>
        {!assets.players || assets.players.length === 0 ? (
          <div className="px-5 py-8 text-center text-[#6f8a7b] text-sm">
            No keepers selected yet — go to the Keepers tab
          </div>
        ) : (
          <div className="divide-y divide-[#284636]">
            {assets.players.map(player => (
              <div key={player.id} className={`flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 ${posBox(player.position)}`}>
                <span className={`text-xs px-2 py-0.5 rounded border font-semibold w-10 text-center ${posPill(player.position)}`}>
                  {player.position}
                </span>
                <div>
                  <div className="text-sm font-medium text-white">{player.name}</div>
                  {player.nflTeam && <div className="text-xs text-[#6f8a7b]">{player.nflTeam}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-[#284636] flex items-center justify-between">
            <h2 className="font-semibold text-white">{YEAR} Draft Picks</h2>
            <span className="text-xs text-[#7ec3ea] font-semibold">{thisYearPicks.length} picks</span>
          </div>
          {thisYearPicks.length === 0 ? (
            <div className="px-5 py-6 text-center text-[#6f8a7b] text-sm">
              {draftPos ? 'No picks (all traded away)' : 'Awaiting draft position assignment'}
            </div>
          ) : (
            <div className="divide-y divide-[#284636]">
              {thisYearPicks.sort((a, b) => a.round - b.round).map(pick => (
                <div key={pick.id} className="flex items-center gap-3 px-4 sm:px-5 py-2.5">
                  <span className="text-xs px-2 py-0.5 rounded bg-[#7ec3ea]/10 text-[#7ec3ea] border border-[#7ec3ea]/20 font-semibold">
                    R{pick.round}
                  </span>
                  <span className="text-sm text-white font-medium">{pick.label}</span>
                  {pick.originalRosterId !== myRosterId && (
                    <span className="text-xs text-[#ff7a45] ml-auto">via trade</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-[#284636] flex items-center justify-between">
            <h2 className="font-semibold text-white">{YEAR + 1} Draft Picks</h2>
            <span className="text-xs text-[#7ec3ea] font-semibold">{nextYearPicks.length} picks</span>
          </div>
          {nextYearPicks.length === 0 ? (
            <div className="px-5 py-6 text-center text-[#6f8a7b] text-sm">
              {draftPos ? 'No picks (all traded away)' : 'Awaiting draft position assignment'}
            </div>
          ) : (
            <div className="divide-y divide-[#284636]">
              {nextYearPicks.sort((a, b) => a.round - b.round).map(pick => (
                <div key={pick.id} className="flex items-center gap-3 px-4 sm:px-5 py-2.5">
                  <span className="text-xs px-2 py-0.5 rounded bg-[#7ec3ea]/10 text-[#7ec3ea] border border-[#7ec3ea]/20 font-semibold">
                    R{pick.round}
                  </span>
                  <span className="text-sm text-white font-medium">{pick.label}</span>
                  {pick.originalRosterId !== myRosterId && (
                    <span className="text-xs text-[#ff7a45] ml-auto">via trade</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {completedTrades.length > 0 && (
        <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#284636]">
            <h2 className="font-semibold text-white">Trade History</h2>
          </div>
          <div className="divide-y divide-[#284636]">
            {completedTrades.map(trade => {
              const other = teams.find(t =>
                t.rosterId === (trade.fromRosterId === myRosterId ? trade.toRosterId : trade.fromRosterId)
              );
              const sentAssets = trade.fromRosterId === myRosterId ? trade.fromAssets : trade.toAssets;
              const receivedAssets = trade.fromRosterId === myRosterId ? trade.toAssets : trade.fromAssets;
              return (
                <div key={trade.id} className="px-5 py-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-semibold text-[#e3a83d]">w/ {other?.teamName}</span>
                    <span className="text-xs text-[#6f8a7b]">{new Date(trade.timestamp).toLocaleDateString()}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="text-[#a3b8ab] mb-1">You sent:</div>
                      {sentAssets.map(a => (
                        <div key={a.id} className="text-red-400">{a.type === 'pick' ? a.label : `${a.name} (${a.position})`}</div>
                      ))}
                    </div>
                    <div>
                      <div className="text-[#a3b8ab] mb-1">You received:</div>
                      {receivedAssets.map(a => (
                        <div key={a.id} className="text-[#e3a83d]">{a.type === 'pick' ? a.label : `${a.name} (${a.position})`}</div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
