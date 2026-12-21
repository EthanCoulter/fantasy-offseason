import React, { useMemo, useState } from 'react';
import useStore, { ROUNDS, YEARS, validateTrade } from '../store';
import { hashPin } from '../utils/pinHash';
import { posPill, posBox, posBoxOn } from '../utils/posColors';
import PinScreen from '../components/PinScreen';

const OFFENSE_POS = ['QB', 'RB', 'WR', 'TE', 'K'];
const IDP_POS = ['DL', 'DE', 'DT', 'LB', 'DB', 'CB', 'S'];
const MOCK_POOL_POSITIONS = [...OFFENSE_POS, ...IDP_POS];

function HypotheticalTradeModal({ open, onClose, teams, teamAssets, onSubmit }) {
  const [sideAId, setSideAId] = useState('');
  const [sideBId, setSideBId] = useState('');
  const [sideASel, setSideASel] = useState([]);
  const [sideBSel, setSideBSel] = useState([]);

  const reset = () => {
    setSideAId(''); setSideBId('');
    setSideASel([]); setSideBSel([]);
  };

  const assetsA = sideAId ? (teamAssets[Number(sideAId)] || { players: [], picks: [] }) : { players: [], picks: [] };
  const assetsB = sideBId ? (teamAssets[Number(sideBId)] || { players: [], picks: [] }) : { players: [], picks: [] };
  const listA = [...(assetsA.players || []), ...(assetsA.picks || [])];
  const listB = [...(assetsB.players || []), ...(assetsB.picks || [])];

  const toggle = (list, setList) => (asset) => {
    setList(prev => prev.some(a => a.id === asset.id) ? prev.filter(a => a.id !== asset.id) : [...prev, asset]);
  };

  const validation = useMemo(() => {
    if (sideASel.length === 0 && sideBSel.length === 0) return null;
    return validateTrade(sideASel, sideBSel);
  }, [sideASel, sideBSel]);

  const teamA = teams.find(t => t.rosterId === Number(sideAId));
  const teamB = teams.find(t => t.rosterId === Number(sideBId));

  const handleSubmit = () => {
    if (!sideAId || !sideBId || sideAId === sideBId) return;
    if (!validation || !validation.valid) return;
    onSubmit({
      id: `mt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      fromRosterId: Number(sideAId),
      toRosterId: Number(sideBId),
      fromAssets: sideASel,
      toAssets: sideBSel,
      timestamp: Date.now(),
    });
    reset();
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center p-4 pt-10 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-3xl bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-[#284636] flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-white">Hypothetical Trade</h3>
            <p className="text-[10px] text-[#6f8a7b]">
              Mock draft only — does not affect real league keepers or picks
            </p>
          </div>
          <button onClick={() => { reset(); onClose(); }} className="text-[#a3b8ab] hover:text-white">✕</button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#a3b8ab] mb-1.5">Team A</label>
              <select
                value={sideAId}
                onChange={e => { setSideAId(e.target.value); setSideASel([]); }}
                className="w-full bg-[#0c1a13] border border-[#284636] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#e3a83d]"
              >
                <option value="">-- Select --</option>
                {teams.filter(t => String(t.rosterId) !== sideBId).map(t => (
                  <option key={t.rosterId} value={t.rosterId}>{t.teamName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#a3b8ab] mb-1.5">Team B</label>
              <select
                value={sideBId}
                onChange={e => { setSideBId(e.target.value); setSideBSel([]); }}
                className="w-full bg-[#0c1a13] border border-[#284636] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#7ec3ea]"
              >
                <option value="">-- Select --</option>
                {teams.filter(t => String(t.rosterId) !== sideAId).map(t => (
                  <option key={t.rosterId} value={t.rosterId}>{t.teamName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-[#e3a83d] mb-2">
                {teamA?.teamName || 'Team A'} sends
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1 bg-[#0c1a13] border border-[#284636] rounded-lg p-2">
                {!sideAId ? (
                  <div className="text-xs text-[#6f8a7b] py-2 px-2">Select a team first</div>
                ) : listA.length === 0 ? (
                  <div className="text-xs text-[#6f8a7b] py-2 px-2">No assets</div>
                ) : listA.map(asset => {
                  const sel = sideASel.some(a => a.id === asset.id);
                  const isPick = asset.type === 'pick';
                  const rowTint = isPick
                    ? sel ? 'bg-[#7ec3ea]/10 border-[#7ec3ea]/40' : 'bg-transparent border-transparent hover:bg-[#183026]'
                    : sel ? posBoxOn(asset.position) : `${posBox(asset.position)} hover:brightness-125`;
                  return (
                    <div
                      key={asset.id}
                      onClick={() => toggle(sideASel, setSideASel)(asset)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer border text-xs ${rowTint}`}
                    >
                      <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${sel ? 'bg-[#e3a83d] border-[#e3a83d]' : 'border-[#284636]'}`}>
                        {sel && <span className="text-black text-[9px] font-bold">✓</span>}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border ${isPick ? 'text-[#7ec3ea] border-[#7ec3ea]/20' : posPill(asset.position)}`}>
                        {isPick ? 'PICK' : asset.position}
                      </span>
                      <span className="text-white truncate">
                        {isPick ? asset.label : asset.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-[#7ec3ea] mb-2">
                {teamB?.teamName || 'Team B'} sends
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1 bg-[#0c1a13] border border-[#284636] rounded-lg p-2">
                {!sideBId ? (
                  <div className="text-xs text-[#6f8a7b] py-2 px-2">Select a team first</div>
                ) : listB.length === 0 ? (
                  <div className="text-xs text-[#6f8a7b] py-2 px-2">No assets</div>
                ) : listB.map(asset => {
                  const sel = sideBSel.some(a => a.id === asset.id);
                  const isPick = asset.type === 'pick';
                  const rowTint = isPick
                    ? sel ? 'bg-[#7ec3ea]/10 border-[#7ec3ea]/40' : 'bg-transparent border-transparent hover:bg-[#183026]'
                    : sel ? posBoxOn(asset.position) : `${posBox(asset.position)} hover:brightness-125`;
                  return (
                    <div
                      key={asset.id}
                      onClick={() => toggle(sideBSel, setSideBSel)(asset)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer border text-xs ${rowTint}`}
                    >
                      <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${sel ? 'bg-[#7ec3ea] border-[#7ec3ea]' : 'border-[#284636]'}`}>
                        {sel && <span className="text-black text-[9px] font-bold">✓</span>}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border ${isPick ? 'text-[#7ec3ea] border-[#7ec3ea]/20' : posPill(asset.position)}`}>
                        {isPick ? 'PICK' : asset.position}
                      </span>
                      <span className="text-white truncate">
                        {isPick ? asset.label : asset.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {validation && (
            <div className={`rounded-lg px-3 py-2 border text-xs ${
              validation.valid
                ? 'bg-[#e3a83d]/5 border-[#e3a83d]/20 text-[#e3a83d]'
                : 'bg-red-500/5 border-red-500/20 text-red-400'
            }`}>
              {validation.valid ? '✓ Trade is valid' : (
                <div>
                  <div className="font-semibold mb-0.5">Invalid trade:</div>
                  {validation.errors.map((e, i) => <div key={i}>• {e}</div>)}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <button
              onClick={() => { reset(); onClose(); }}
              className="px-4 py-2 text-xs text-[#a3b8ab] hover:text-white border border-[#284636] rounded-lg"
            >Cancel</button>
            <button
              onClick={handleSubmit}
              disabled={!sideAId || !sideBId || !validation || !validation.valid}
              className="px-4 py-2 text-xs bg-[#7ec3ea] text-black font-semibold rounded-lg hover:bg-[#98d0f0] disabled:opacity-30 disabled:cursor-not-allowed"
            >Apply to Mock Draft</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerPicker({ open, onClose, availablePlayers, onSelect, title }) {
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('adp'); // 'adp' | 'name'

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const base = availablePlayers
      .filter(p => {
        if (posFilter === 'ALL') return true;
        if (posFilter === 'IDP') return IDP_POS.includes(p.position);
        if (posFilter === 'OFF') return OFFENSE_POS.includes(p.position);
        return p.position === posFilter;
      })
      .filter(p => !q || p.name.toLowerCase().includes(q) || (p.team || '').toLowerCase().includes(q));

    const sorted = [...base].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      // adp — nulls last, then alpha
      if (a.adp == null && b.adp == null) return a.name.localeCompare(b.name);
      if (a.adp == null) return 1;
      if (b.adp == null) return -1;
      return a.adp - b.adp;
    });

    return sorted.slice(0, 300);
  }, [availablePlayers, query, posFilter, sortBy]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center p-4 pt-10" onClick={onClose}>
      <div className="w-full max-w-2xl bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-[#284636] flex items-center justify-between">
          <h3 className="font-semibold text-white">{title}</h3>
          <button onClick={onClose} className="text-[#a3b8ab] hover:text-white">✕</button>
        </div>
        <div className="px-5 py-3 border-b border-[#284636] space-y-2">
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search name or team..."
            className="w-full bg-[#183026] border border-[#284636] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#e3a83d]"
          />
          <div className="flex gap-1.5 flex-wrap">
            {['ALL', 'OFF', 'QB', 'RB', 'WR', 'TE', 'K', 'IDP', 'DL', 'LB', 'DB'].map(p => (
              <button
                key={p}
                onClick={() => setPosFilter(p)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  posFilter === p
                    ? 'bg-[#e3a83d] text-black'
                    : 'bg-[#183026] text-[#a3b8ab] hover:text-white'
                }`}
              >{p}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[10px] uppercase tracking-wider text-[#6f8a7b]">Sort</span>
            {[
              { id: 'adp', label: 'ADP' },
              { id: 'name', label: 'Name' },
            ].map(opt => (
              <button
                key={opt.id}
                onClick={() => setSortBy(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  sortBy === opt.id
                    ? 'bg-[#7ec3ea]/20 text-[#7ec3ea] border border-[#7ec3ea]/40'
                    : 'bg-[#183026] text-[#a3b8ab] hover:text-white border border-transparent'
                }`}
              >{opt.label}</button>
            ))}
          </div>
        </div>
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#284636]">
          {filtered.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-[#a3b8ab]">No players found</div>
          ) : filtered.map(p => (
            <button
              key={p.id}
              onClick={() => { onSelect(p); onClose(); }}
              className="w-full px-5 py-2.5 flex items-center gap-3 hover:bg-[#183026] transition-colors text-left"
            >
              <span className="text-[10px] font-bold text-[#6f8a7b] w-10 text-right">#{p.adp || '—'}</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border w-9 text-center ${posPill(p.position)}`}>
                {p.position}
              </span>
              <span className="flex-1 text-sm text-white truncate">{p.name}</span>
              <span className="text-xs text-[#a3b8ab] w-10 text-right">{p.team || 'FA'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function MockDraftPage() {
  const {
    currentUser, teams, teamAssets, draftPositions, playerDB, keepers,
    mockDrafts, saveMockDraft, updateMockDraftPicks, deleteMockDraft,
    addMockTrade, removeMockTrade, clearMockDraftPicks,
    savedMockDrafts, saveMockDraftAs, overwriteSavedMockDraft,
    renameSavedMockDraft, deleteSavedMockDraft, loadSavedMockDraft,
  } = useStore();
  const [unlocked, setUnlocked] = useState(false);
  const [pinError, setPinError] = useState('');
  const [selectedYear, setSelectedYear] = useState(YEARS[0]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState(null);
  const [mockTradeOpen, setMockTradeOpen] = useState(false);
  const [savedPanelOpen, setSavedPanelOpen] = useState(false);

  const rosterId = currentUser?.rosterId;
  const myBoard = rosterId ? mockDrafts[rosterId] : null;
  const hasBoard = !!myBoard;

  // All kept players across league → exclude from pool
  const keptPlayerIds = useMemo(() => {
    const s = new Set();
    Object.values(keepers).forEach(arr => (arr || []).forEach(id => s.add(id)));
    return s;
  }, [keepers]);

  // Build player pool (with ADP = search_rank)
  const players = useMemo(() => {
    if (!playerDB) return [];
    return Object.entries(playerDB)
      .filter(([id, p]) => p && p.position && MOCK_POOL_POSITIONS.includes(p.position))
      // Keep rookies (no team yet) and active players. Only drop retired
      // players so the pool stays browseable without losing draft-class guys.
      .filter(([id, p]) => p.status !== 'Retired')
      .filter(([id]) => !keptPlayerIds.has(id))
      .map(([id, p]) => ({
        id,
        name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() || id,
        position: p.position,
        team: p.team,
        adp: p.search_rank && p.search_rank < 9999 ? p.search_rank : null,
      }))
      .sort((a, b) => {
        if (a.adp == null && b.adp == null) return a.name.localeCompare(b.name);
        if (a.adp == null) return 1;
        if (b.adp == null) return -1;
        return a.adp - b.adp;
      });
  }, [playerDB, keptPlayerIds]);

  // Hypothetical mock trades the user has layered on top of real ownership.
  // Stored as type='mockTrade' entries inside the mockDraft.picks JSONB array.
  const mockTrades = useMemo(
    () => (myBoard?.picks || []).filter(p => p && p.type === 'mockTrade'),
    [myBoard]
  );

  // Build draft order.
  // Current year: slots keyed by round × rank (1..12) using commissioner rankings.
  // Future year: slots keyed by round × original-roster id (no rank yet).
  // Hypothetical mockTrades are applied as an ownership overlay.
  const draftSlots = useMemo(() => {
    const slotsByYear = {};
    YEARS.forEach(y => { slotsByYear[y] = []; });
    teams.forEach(team => {
      const assets = teamAssets[team.rosterId];
      (assets?.picks || []).forEach(pick => {
        const isCurrent = pick.year === YEARS[0];
        if (isCurrent && !pick.position) return; // current year needs a rank
        slotsByYear[pick.year]?.push({
          round: pick.round,
          rank: pick.position || null,
          currentOwner: pick.currentRosterId,
          originalOwner: pick.originalRosterId,
          year: pick.year,
          slotKey: isCurrent
            ? `${pick.year}_${pick.round}_${pick.position}`
            : `${pick.year}_${pick.round}_orig${pick.originalRosterId}`,
        });
      });
    });

    // Apply mockTrades as an overlay on currentOwner, in order. Picks are
    // matched by (year, round, originalRosterId) — the stable identity.
    const allSlotsFlat = Object.values(slotsByYear).flat();
    const findSlot = (pickAsset) => allSlotsFlat.find(
      s =>
        s.year === pickAsset.year &&
        s.round === pickAsset.round &&
        s.originalOwner === pickAsset.originalRosterId
    );
    mockTrades
      .slice()
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      .forEach(mt => {
        (mt.fromAssets || []).filter(a => a.type === 'pick').forEach(p => {
          const s = findSlot(p);
          if (s) s.currentOwner = mt.toRosterId;
        });
        (mt.toAssets || []).filter(a => a.type === 'pick').forEach(p => {
          const s = findSlot(p);
          if (s) s.currentOwner = mt.fromRosterId;
        });
      });

    Object.values(slotsByYear).forEach(arr =>
      arr.sort((a, b) =>
        a.round - b.round ||
        (a.rank || 0) - (b.rank || 0) ||
        a.originalOwner - b.originalOwner
      )
    );
    return slotsByYear;
  }, [teams, teamAssets, mockTrades]);

  // Picked-player set in my current mock draft (to disable in picker)
  const pickedInMockIds = useMemo(() => {
    const s = new Set();
    (myBoard?.picks || []).forEach(p => p.playerId && s.add(p.playerId));
    return s;
  }, [myBoard]);

  const availableForPicker = useMemo(
    () => players.filter(p => !pickedInMockIds.has(p.id)),
    [players, pickedInMockIds]
  );

  const handleCreatePin = async ({ pin, error }) => {
    if (error) { setPinError(error); return; }
    setPinError('');
    const h = await hashPin(pin);
    await saveMockDraft(rosterId, h, []);
    setUnlocked(true);
  };

  const handleUnlock = async ({ pin, error }) => {
    if (error) { setPinError(error); return; }
    const h = await hashPin(pin);
    if (h !== myBoard.pinHash) { setPinError('Incorrect PIN'); return; }
    setPinError('');
    setUnlocked(true);
  };

  const handleReset = async () => {
    if (!window.confirm('This will permanently delete your mock draft board AND all of your named saved drafts. Continue?')) return;
    // Nuke every named save for this manager too — leaving them around
    // would orphan them with no way to load (the new PIN belongs to a
    // fresh board so the old saves would be unreachable from this UI).
    const mySaved = savedMockDrafts?.[rosterId] || [];
    await Promise.all(mySaved.map(sv => deleteSavedMockDraft(sv.id)));
    await deleteMockDraft(rosterId);
    setUnlocked(false);
    setPinError('');
  };

  const openPicker = (slot) => {
    setActiveSlot(slot);
    setPickerOpen(true);
  };

  const selectPlayer = async (player) => {
    if (!activeSlot) return;
    const picks = [...(myBoard?.picks || [])];
    const key = activeSlot.slotKey;
    const existingIdx = picks.findIndex(
      p => p && p.type !== 'mockTrade' && p.key === key
    );
    const entry = {
      key,
      year: activeSlot.year,
      round: activeSlot.round,
      rank: activeSlot.rank,
      originalOwner: activeSlot.originalOwner,
      playerId: player.id,
    };
    if (existingIdx >= 0) picks[existingIdx] = entry;
    else picks.push(entry);
    await updateMockDraftPicks(rosterId, picks);
  };

  const clearPick = async (slot) => {
    // Only drop the matching slot entry — keep mockTrades intact
    const picks = (myBoard?.picks || []).filter(
      p => !(p && p.type !== 'mockTrade' && p.key === slot.slotKey)
    );
    await updateMockDraftPicks(rosterId, picks);
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all picks AND hypothetical trades from your mock draft board?')) return;
    await clearMockDraftPicks(rosterId);
  };

  // Saved-draft handlers. Every save is a snapshot of the working board's
  // full picks array (including hypothetical mockTrades) under a name the
  // manager picks. Privacy: the panel only ever reads
  // savedMockDrafts[currentUser.rosterId], so no manager can see another
  // manager's saves — and the page-level PIN gate keeps non-owners out of
  // this UI to begin with.
  const mySaved = useMemo(
    () => (rosterId ? (savedMockDrafts?.[rosterId] || []) : []),
    [savedMockDrafts, rosterId]
  );

  const handleSaveAs = async () => {
    const name = window.prompt('Name this mock draft (e.g. "Best-case", "If Bijan slides")');
    if (!name) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    if (mySaved.some(s => s.name.toLowerCase() === trimmed.toLowerCase())) {
      const overwrite = window.confirm(
        `You already have a save named "${trimmed}". Overwrite it with the current board?`
      );
      if (!overwrite) return;
      const existing = mySaved.find(s => s.name.toLowerCase() === trimmed.toLowerCase());
      await overwriteSavedMockDraft(existing.id, myBoard?.picks || []);
      setSavedPanelOpen(true);
      return;
    }
    await saveMockDraftAs(rosterId, trimmed, myBoard?.picks || []);
    setSavedPanelOpen(true);
  };

  const handleLoadSaved = async (saved) => {
    if (realPickCount > 0 || mockTrades.length > 0) {
      const ok = window.confirm(
        `Load "${saved.name}"? This will replace your current board (${realPickCount} pick${realPickCount === 1 ? '' : 's'}, ${mockTrades.length} hypothetical trade${mockTrades.length === 1 ? '' : 's'}). Save it first if you want to keep it.`
      );
      if (!ok) return;
    }
    await loadSavedMockDraft(rosterId, saved.id);
  };

  const handleDeleteSaved = async (saved) => {
    if (!window.confirm(`Delete saved draft "${saved.name}"? This cannot be undone.`)) return;
    await deleteSavedMockDraft(saved.id);
  };

  const handleRenameSaved = async (saved) => {
    const next = window.prompt('Rename to:', saved.name);
    if (next == null) return;
    const trimmed = next.trim();
    if (!trimmed || trimmed === saved.name) return;
    await renameSavedMockDraft(saved.id, trimmed);
  };

  const handleOverwriteSaved = async (saved) => {
    if (!window.confirm(`Overwrite "${saved.name}" with the current board state?`)) return;
    await overwriteSavedMockDraft(saved.id, myBoard?.picks || []);
  };

  const getTeamName = (rid) => teams.find(t => t.rosterId === rid)?.teamName || '—';
  const getTeamShort = (rid) => teams.find(t => t.rosterId === rid)?.teamName.substring(0, 14) || '—';

  // Early states
  if (!rosterId) {
    return <div className="text-[#a3b8ab]">Mock Draft Board is for managers only.</div>;
  }

  const anyAssigned = Object.keys(draftPositions).length > 0;
  if (!anyAssigned) {
    return (
      <div className="bg-[#11231a] border border-[#284636] rounded-2xl px-5 py-12 text-center">
        <div className="text-3xl mb-2">📋</div>
        <div className="text-sm text-[#a3b8ab]">The commissioner must assign draft positions before mock drafts are available.</div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-black text-white" style={{ fontFamily: "'Big Shoulders Display', sans-serif", letterSpacing: '0.05em' }}>
            MOCK DRAFT BOARD
          </h1>
          <p className="text-[#a3b8ab] text-sm">Private · PIN-protected</p>
        </div>
        <PinScreen
          mode={hasBoard ? 'unlock' : 'create'}
          onSubmit={hasBoard ? handleUnlock : handleCreatePin}
          onReset={hasBoard ? handleReset : null}
          error={pinError}
          title={hasBoard ? 'Unlock Mock Draft Board' : 'Create Your Mock Draft Board'}
          description={hasBoard
            ? 'Enter your PIN to access your private mock draft board.'
            : 'Set a PIN to keep your board private. The same PIN unlocks your Draft Queue.'}
          resetLabel="Forgot PIN? Reset board (wipes your picks AND saved drafts)"
        />
      </div>
    );
  }

  const slots = draftSlots[selectedYear] || [];
  const pickMap = {};
  (myBoard?.picks || [])
    .filter(p => p && p.type !== 'mockTrade' && p.key)
    .forEach(p => { pickMap[p.key] = p; });
  const filledCount = slots.filter(s => pickMap[s.slotKey]).length;
  const realPickCount = (myBoard?.picks || []).filter(
    p => p && p.type !== 'mockTrade'
  ).length;
  const isCurrentMockYear = selectedYear === YEARS[0];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-black text-white" style={{ fontFamily: "'Big Shoulders Display', sans-serif", letterSpacing: '0.05em' }}>
            MOCK DRAFT BOARD
          </h1>
          <p className="text-[#a3b8ab] text-sm">
            Your private prediction · {filledCount}/{slots.length} picks filled
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <div className="flex gap-1 p-1 bg-[#11231a] rounded-xl border border-[#284636]">
            {YEARS.map(y => (
              <button
                key={y}
                onClick={() => setSelectedYear(y)}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  selectedYear === y ? 'bg-[#183026] text-white' : 'text-[#a3b8ab] hover:text-white'
                }`}
              >{y}</button>
            ))}
          </div>
          <button
            onClick={() => setMockTradeOpen(true)}
            className="px-3 py-1.5 text-xs text-[#7ec3ea] hover:text-white border border-[#7ec3ea]/30 hover:border-[#7ec3ea] bg-[#7ec3ea]/10 rounded-xl transition-colors"
            title="Simulate a trade in this mock draft only (doesn't affect real league state)"
          >⇄ Hypothetical Trade</button>
          <button
            onClick={handleSaveAs}
            disabled={realPickCount === 0 && mockTrades.length === 0}
            title="Save the current board under a name so you can come back to it later"
            className="px-3 py-1.5 text-xs text-[#e3a83d] hover:text-white border border-[#e3a83d]/30 hover:border-[#e3a83d] bg-[#e3a83d]/10 rounded-xl transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >💾 Save As…</button>
          <button
            onClick={() => setSavedPanelOpen(o => !o)}
            className={`px-3 py-1.5 text-xs border rounded-xl transition-colors ${
              savedPanelOpen
                ? 'bg-[#183026] text-white border-[#284636]'
                : 'text-[#a3b8ab] border-[#284636] hover:text-white'
            }`}
            title="View / load / delete your saved mock drafts"
          >📚 Saved ({mySaved.length})</button>
          <button
            onClick={handleClearAll}
            disabled={realPickCount === 0}
            className="px-3 py-1.5 text-xs text-[#ff7a45] hover:text-white border border-[#ff7a45]/30 hover:border-[#ff7a45] bg-[#ff7a45]/10 rounded-xl transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >Clear All</button>
          <button
            onClick={() => { setUnlocked(false); setPinError(''); }}
            className="px-3 py-1.5 text-xs text-[#a3b8ab] hover:text-white border border-[#284636] rounded-xl"
          >🔒 Lock</button>
        </div>
      </div>

      {mockTrades.length > 0 && (
        <div className="bg-[#7ec3ea]/5 border border-[#7ec3ea]/20 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-semibold text-[#7ec3ea] uppercase tracking-wider">
              🧪 Hypothetical Trades ({mockTrades.length})
            </div>
            <div className="text-[10px] text-[#6f8a7b]">
              Mock-only — does not affect real league
            </div>
          </div>
          <div className="space-y-1.5">
            {mockTrades.map(mt => {
              const fromTeam = teams.find(t => t.rosterId === mt.fromRosterId);
              const toTeam = teams.find(t => t.rosterId === mt.toRosterId);
              const fmt = (assets) =>
                (assets || [])
                  .map(a => (a.type === 'pick' ? a.label : `${a.name} (${a.position})`))
                  .join(', ');
              return (
                <div
                  key={mt.id}
                  className="flex items-center gap-2 text-xs bg-[#0c1a13] border border-[#284636] rounded-lg px-3 py-2"
                >
                  <div className="flex-1">
                    <span className="text-white font-semibold">{fromTeam?.teamName}</span>
                    <span className="text-[#6f8a7b]"> sends </span>
                    <span className="text-[#e3a83d]">{fmt(mt.fromAssets)}</span>
                    <span className="text-[#6f8a7b]"> to </span>
                    <span className="text-white font-semibold">{toTeam?.teamName}</span>
                    <span className="text-[#6f8a7b]"> for </span>
                    <span className="text-[#7ec3ea]">{fmt(mt.toAssets)}</span>
                  </div>
                  <button
                    onClick={() => removeMockTrade(rosterId, mt.id)}
                    className="text-[#6f8a7b] hover:text-red-400 text-sm px-1"
                    title="Undo this hypothetical"
                  >✕</button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {savedPanelOpen && (
        <div className="bg-[#e3a83d]/5 border border-[#e3a83d]/20 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-semibold text-[#e3a83d] uppercase tracking-wider">
              📚 My Saved Mock Drafts ({mySaved.length})
            </div>
            <div className="text-[10px] text-[#6f8a7b]">
              Private to your team — only you see these
            </div>
          </div>
          {mySaved.length === 0 ? (
            <div className="text-xs text-[#6f8a7b] py-2">
              You haven't saved any mock drafts yet. Build a board you like and click "💾 Save As…" to keep it.
            </div>
          ) : (
            <div className="space-y-1.5">
              {mySaved.map(sv => {
                const realCount = (sv.picks || []).filter(p => p && p.type !== 'mockTrade').length;
                const tradeCount = (sv.picks || []).filter(p => p && p.type === 'mockTrade').length;
                const when = sv.updatedAt
                  ? new Date(sv.updatedAt).toLocaleString(undefined, {
                      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
                    })
                  : '';
                return (
                  // Mobile: stack name+meta on top, buttons wrap on a second
                  // row. Desktop (sm+): name | actions side-by-side. Without
                  // this the four action buttons squeezed the name down to
                  // a few characters on a phone.
                  <div
                    key={sv.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs bg-[#0c1a13] border border-[#284636] rounded-lg px-3 py-2"
                  >
                    <div className="flex-1 min-w-0 sm:pr-2">
                      <div className="text-sm font-semibold text-white break-words">{sv.name}</div>
                      <div className="text-[10px] text-[#6f8a7b] mt-0.5">
                        {realCount} pick{realCount === 1 ? '' : 's'}
                        {tradeCount > 0 && ` · ${tradeCount} hypothetical trade${tradeCount === 1 ? '' : 's'}`}
                        {when && ` · saved ${when}`}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:gap-1.5 sm:shrink-0">
                      <button
                        onClick={() => handleLoadSaved(sv)}
                        className="flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-semibold text-[#7ec3ea] border border-[#7ec3ea]/30 rounded-lg hover:bg-[#7ec3ea]/10"
                        title="Load this save onto the working board (replaces current picks)"
                      >View / Load</button>
                      <button
                        onClick={() => handleOverwriteSaved(sv)}
                        className="flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-semibold text-[#e3a83d] border border-[#e3a83d]/30 rounded-lg hover:bg-[#e3a83d]/10"
                        title="Update this save with the current working board"
                      >Update</button>
                      <button
                        onClick={() => handleRenameSaved(sv)}
                        className="flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-semibold text-[#a3b8ab] border border-[#284636] rounded-lg hover:text-white"
                      >Rename</button>
                      <button
                        onClick={() => handleDeleteSaved(sv)}
                        className="flex-1 sm:flex-none px-2.5 py-1 text-[11px] font-semibold text-[#a3b8ab] border border-[#284636] rounded-lg hover:text-red-400 hover:border-red-400/40"
                      >Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="bg-[#11231a] border border-[#284636] rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#284636] flex items-center justify-between">
          <h2 className="font-semibold text-white text-sm">
            {selectedYear} Draft Predictions
            {!isCurrentMockYear && (
              <span className="ml-2 text-[11px] text-[#7ec3ea] font-normal">
                round-only · no slot numbers yet
              </span>
            )}
          </h2>
          <span className="text-xs text-[#a3b8ab]">Click any slot to pick a player</span>
        </div>
        <div className="divide-y divide-[#284636]">
          {Array.from({ length: ROUNDS }, (_, i) => i + 1).map(round => {
            const roundSlots = isCurrentMockYear
              ? Array.from({ length: 12 }, (_, i) => i + 1).map(rank =>
                  slots.find(s => s.round === round && s.rank === rank) || null
                )
              : slots.filter(s => s.round === round);

            return (
            <div key={round} className="px-5 py-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#a3b8ab] mb-2">Round {round}</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {roundSlots.map((slot, idx) => {
                  if (!slot) {
                    return (
                      <div
                        key={`empty-${round}-${idx}`}
                        className="rounded-lg border border-dashed border-[#284636] p-2 text-center text-[10px] text-[#6f8a7b]"
                      >
                        {round}.{String(idx + 1).padStart(2, '0')} —
                      </div>
                    );
                  }
                  const pick = pickMap[slot.slotKey];
                  const player = pick ? playerDB[pick.playerId] : null;
                  const isTraded = slot.currentOwner !== slot.originalOwner;
                  const playerName = player ? (player.full_name || `${player.first_name || ''} ${player.last_name || ''}`.trim()) : null;

                  const slotFill = pick && player
                    ? posBoxOn(player.position)
                    : 'bg-[#183026] border-[#284636]';

                  const slotLabel = isCurrentMockYear
                    ? `${round}.${String(slot.rank).padStart(2, '0')}`
                    : `R${round}`;

                  return (
                    <button
                      key={slot.slotKey}
                      onClick={() => openPicker(slot)}
                      className={`group rounded-lg border p-2 text-left transition-all hover:border-white/40 ${slotFill}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-[#a3b8ab]">
                          {slotLabel}
                        </span>
                        {pick && (
                          <span
                            onClick={(e) => { e.stopPropagation(); clearPick(slot); }}
                            className="text-[10px] text-[#6f8a7b] hover:text-red-400"
                            title="Clear pick"
                          >✕</span>
                        )}
                      </div>
                      <div className={`text-[9px] truncate ${isTraded ? 'text-[#ff7a45]' : 'text-[#6f8a7b]'}`}>
                        {isCurrentMockYear
                          ? (<>
                              {getTeamShort(slot.currentOwner)}
                              {isTraded && ` [orig ${getTeamShort(slot.originalOwner)}]`}
                            </>)
                          : (<>
                              {getTeamShort(slot.originalOwner)}
                              {isTraded && ` → ${getTeamShort(slot.currentOwner)}`}
                            </>)
                        }
                      </div>
                      <div className="mt-1">
                        {pick && player ? (
                          <>
                            <div className="text-xs font-semibold text-white truncate">{playerName}</div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className={`text-[9px] font-bold px-1 rounded border ${posPill(player.position)}`}>{player.position}</span>
                              <span className="text-[9px] text-[#a3b8ab]">{player.team || 'FA'}</span>
                            </div>
                          </>
                        ) : (
                          <div className="text-[11px] text-[#6f8a7b] italic">+ pick player</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })}
        </div>
      </div>

      <HypotheticalTradeModal
        open={mockTradeOpen}
        onClose={() => setMockTradeOpen(false)}
        teams={teams}
        teamAssets={teamAssets}
        onSubmit={(mt) => addMockTrade(rosterId, mt)}
      />

      <PlayerPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        availablePlayers={availableForPicker}
        onSelect={selectPlayer}
        title={activeSlot
          ? `Pick for ${
              activeSlot.rank
                ? `${activeSlot.round}.${String(activeSlot.rank).padStart(2, '0')}`
                : `${activeSlot.year} R${activeSlot.round}`
            } — ${getTeamName(activeSlot.currentOwner)}${
              activeSlot.currentOwner !== activeSlot.originalOwner
                ? ` (orig ${getTeamName(activeSlot.originalOwner)})`
                : ''
            }`
          : 'Select player'}
      />
    </div>
  );
}
