import React from "react";
import useStore from "../store";

const POSITIONS = Array.from({ length: 12 }, (_, i) => i + 1);

export default function CommissionerPage() {
  const {
    teams,
    draftPositions,
    setDraftPosition,
    trades,
    updateTradeStatus,
    getTeam,
    keepers,
    teamAssets,
  } = useStore();

  // Check if position is already taken by another team
  const takenPositions = Object.entries(draftPositions).reduce(
    (acc, [rid, pos]) => {
      acc[pos] = Number(rid);
      return acc;
    },
    {},
  );

  const handlePositionChange = (rosterId, position) => {
    const pos = Number(position);
    // If another team has this position, swap them
    const conflictRosterId = takenPositions[pos];
    if (conflictRosterId && conflictRosterId !== rosterId) {
      const oldPos = draftPositions[rosterId];
      if (oldPos) setDraftPosition(conflictRosterId, oldPos);
    }
    setDraftPosition(rosterId, pos);
  };

  const allAssigned = teams.every((t) => draftPositions[t.rosterId]);
  const pendingTrades = trades.filter((t) => t.status === "pending");

  const keeperCount = (rosterId) => (keepers[rosterId] || []).length;
  const assetCount = (rosterId) => {
    const a = teamAssets[rosterId];
    if (!a) return { players: 0, picks: 0 };
    return { players: a.players?.length || 0, picks: a.picks?.length || 0 };
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1
            className="text-2xl font-black text-white"
            style={{
              fontFamily: "'Big Shoulders Display', sans-serif",
              letterSpacing: "0.05em",
            }}
          >
            COMMISSIONER PANEL
          </h1>
          <p className="text-[#a3b8ab] text-sm mt-0.5">
            Assign draft positions & manage the league
          </p>
        </div>
        {allAssigned && (
          <span className="px-3 py-1 bg-[#e3a83d]/10 text-[#e3a83d] text-xs font-semibold rounded-full border border-[#e3a83d]/20">
            ✓ All positions assigned
          </span>
        )}
      </div>

      {/* Draft Position Assignment */}
      <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#284636] flex items-center justify-between">
          <h2 className="font-semibold text-white">
            Draft Position Assignment
          </h2>
          <p className="text-xs text-[#a3b8ab]">
            Position determines all 8 rounds (e.g. pos 3 = 1.03, 2.03...)
          </p>
        </div>
        <div className="divide-y divide-[#284636]">
          {teams.map((team, idx) => {
            const assigned = draftPositions[team.rosterId];
            const counts = assetCount(team.rosterId);
            return (
              <div
                key={team.rosterId}
                className="flex items-center gap-4 px-5 py-3 hover:bg-[#183026] transition-colors"
              >
                {/* Avatar */}
                <div className="w-9 h-9 rounded-full bg-[#183026] border border-[#284636] flex items-center justify-center overflow-hidden shrink-0">
                  {team.avatar ? (
                    <img
                      src={team.avatar}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-sm font-bold text-[#e3a83d]">
                      {team.displayName[0]?.toUpperCase()}
                    </span>
                  )}
                </div>

                {/* Team info */}
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-white text-sm truncate">
                    {team.teamName}
                  </div>
                  <div className="text-xs text-[#a3b8ab]">
                    {team.displayName} · {team.wins}W–{team.losses}L
                  </div>
                </div>

                {/* Keeper status */}
                <div className="text-xs text-center hidden sm:block">
                  <div
                    className={`font-semibold ${keeperCount(team.rosterId) > 0 ? "text-[#e3a83d]" : "text-[#6f8a7b]"}`}
                  >
                    {keeperCount(team.rosterId)}/6
                  </div>
                  <div className="text-[#6f8a7b]">keepers</div>
                </div>

                {/* Asset count */}
                <div className="text-xs text-center hidden sm:block">
                  <div
                    className={`font-semibold ${counts.picks > 0 ? "text-[#7ec3ea]" : "text-[#6f8a7b]"}`}
                  >
                    {counts.picks}
                  </div>
                  <div className="text-[#6f8a7b]">picks</div>
                </div>

                {/* Draft position selector */}
                <div className="shrink-0">
                  <select
                    value={assigned || ""}
                    onChange={(e) =>
                      handlePositionChange(team.rosterId, e.target.value)
                    }
                    className={`bg-[#183026] border rounded-lg px-3 py-1.5 text-sm focus:outline-none transition-colors appearance-none cursor-pointer ${
                      assigned
                        ? "border-[#e3a83d]/40 text-[#e3a83d]"
                        : "border-[#284636] text-[#a3b8ab]"
                    }`}
                  >
                    <option value="">-- Pick --</option>
                    {POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        Position {p}
                        {takenPositions[p] &&
                        takenPositions[p] !== team.rosterId
                          ? " ⚠"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Preview */}
                {assigned && (
                  <div className="text-xs text-[#a3b8ab] w-28 hidden md:block">
                    1.{String(assigned).padStart(2, "0")}, 2.
                    {String(assigned).padStart(2, "0")}...
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Pending Trades */}
      <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#284636] flex items-center justify-between">
          <h2 className="font-semibold text-white">Pending Trades</h2>
          {pendingTrades.length > 0 && (
            <span className="px-2 py-0.5 bg-yellow-400/10 text-yellow-400 text-xs font-bold rounded-full border border-yellow-400/20">
              {pendingTrades.length} pending
            </span>
          )}
        </div>
        {pendingTrades.length === 0 ? (
          <div className="px-5 py-8 text-center text-[#6f8a7b] text-sm">
            No pending trades
          </div>
        ) : (
          <div className="divide-y divide-[#284636]">
            {pendingTrades.map((trade) => {
              const fromTeam = getTeam(trade.fromRosterId);
              const toTeam = getTeam(trade.toRosterId);
              return (
                <div key={trade.id} className="px-5 py-4">
                  <div className="flex items-start gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-semibold text-[#a3b8ab] uppercase tracking-wider">
                          Trade Proposal
                        </span>
                        <span className="text-xs text-[#6f8a7b]">
                          {new Date(trade.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs font-semibold text-[#e3a83d] mb-1">
                            {fromTeam?.teamName} sends:
                          </div>
                          <div className="space-y-0.5">
                            {trade.fromAssets.map((a) => (
                              <div
                                key={a.id}
                                className="text-xs text-[#a3b8ab] flex items-center gap-1.5"
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${a.type === "pick" ? "bg-[#7ec3ea]" : "bg-[#e3a83d]"}`}
                                />
                                {a.type === "pick"
                                  ? a.label
                                  : `${a.name} (${a.position})`}
                              </div>
                            ))}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-[#ff7a45] mb-1">
                            {toTeam?.teamName} sends:
                          </div>
                          <div className="space-y-0.5">
                            {trade.toAssets.map((a) => (
                              <div
                                key={a.id}
                                className="text-xs text-[#a3b8ab] flex items-center gap-1.5"
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${a.type === "pick" ? "bg-[#7ec3ea]" : "bg-[#e3a83d]"}`}
                                />
                                {a.type === "pick"
                                  ? a.label
                                  : `${a.name} (${a.position})`}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 shrink-0">
                      <button
                        onClick={() => updateTradeStatus(trade.id, "accepted")}
                        className="px-4 py-1.5 bg-[#e3a83d] text-black text-xs font-semibold rounded-lg hover:bg-[#f0bd5a] transition-colors"
                      >
                        Force Accept
                      </button>
                      <button
                        onClick={() => updateTradeStatus(trade.id, "rejected")}
                        className="px-4 py-1.5 bg-red-500/10 text-red-400 border border-red-500/20 text-xs font-semibold rounded-lg hover:bg-red-500/20 transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* League Summary */}
      <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#284636]">
          <h2 className="font-semibold text-white">League Asset Summary</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#284636]">
                <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#a3b8ab]">
                  Team
                </th>
                <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#a3b8ab]">
                  Draft Pos
                </th>
                <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#a3b8ab]">
                  Keepers
                </th>
                <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#a3b8ab]">
                  Picks
                </th>
                <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#a3b8ab]">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#284636]">
              {teams.map((team) => {
                const pos = draftPositions[team.rosterId];
                const kCount = keeperCount(team.rosterId);
                const counts = assetCount(team.rosterId);
                const ready = pos && kCount > 0;
                return (
                  <tr
                    key={team.rosterId}
                    className="hover:bg-[#183026] transition-colors"
                  >
                    <td className="px-5 py-3 font-medium text-white">
                      {team.teamName}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {pos ? (
                        <span className="text-[#e3a83d] font-bold">{pos}</span>
                      ) : (
                        <span className="text-[#6f8a7b]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={kCount > 0 ? "text-white" : "text-[#6f8a7b]"}
                      >
                        {kCount}/6
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={
                          counts.picks > 0 ? "text-[#7ec3ea]" : "text-[#6f8a7b]"
                        }
                      >
                        {counts.picks}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                          ready
                            ? "bg-[#e3a83d]/10 text-[#e3a83d] border border-[#e3a83d]/20"
                            : "bg-[#284636] text-[#a3b8ab]"
                        }`}
                      >
                        {ready ? "Ready" : "Pending"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

