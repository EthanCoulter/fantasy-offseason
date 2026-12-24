import { create } from 'zustand';
import { supabase, TABLES } from './utils/supabase';
import { fetchMemePicks } from './utils/memePicks';
import { draftRank } from './utils/draftRank';
import { isTrialDraft, settleTrialTrades, withTrialTrades } from './utils/trialTrades';
import { EMPTY_TIMEOUTS, TRADE_TIMEOUT_SECONDS, timeoutsLeft, pauseMsLeft, pausedMs, hasPendingOffer } from './utils/tradeTimeouts';

import { SEASON, LEAGUE_ID, LEAGUE_NAME } from './season';
export { SEASON, LEAGUE_ID, LEAGUE_NAME };

export const ROUNDS = 14;
// Current draft year first, then the future year whose picks can be traded.
export const YEARS = [SEASON, SEASON + 1];

// Once a team has this many roster spots filled (keepers + drafted players),
// the live draft skips their remaining picks. Set on the league side to match
// the active roster cap so nobody draft a 18th player they can't roster. Mock
// drafts intentionally ignore this — they're hypothetical and a manager may
// want to see "what if I drafted 14 deep."
export const ROSTER_SIZE_LIMIT = 17;
export const BASE_OFFENSE_KEEPERS = 5;
export const BASE_DEFENSE_KEEPERS = 1;
export const OFFENSE_POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'FB'];
export const COMMISSIONER_PASSWORD = 'commish2024';

// Per-team keeper-position overrides. Dual-threat players (e.g. Travis Hunter)
// are Sleeper-coded by their primary offensive slot, but a manager may use
// them as a defensive keeper. Match by team display name + player full name,
// both case-insensitive.
export const KEEPER_POSITION_OVERRIDES = [
  { teamDisplayName: 'BrendanWalsh10', playerName: 'Travis Hunter', treatAs: 'DEF' },
];

export function isOffensive(position) {
  return OFFENSE_POSITIONS.includes(position);
}

// Effective keeper-side classification for a player on a given team.
// Returns true if the player counts as offensive for keeper-slot math.
export function isOffensiveForTeam(player, team) {
  if (!player) return false;
  const overrides = KEEPER_POSITION_OVERRIDES;
  const teamName = (team?.displayName || '').toLowerCase();
  const playerName = (
    player.full_name ||
    `${player.first_name || ''} ${player.last_name || ''}`.trim() ||
    player.name ||
    ''
  ).toLowerCase();
  const override = overrides.find(
    o =>
      teamName === o.teamDisplayName.toLowerCase() &&
      playerName === o.playerName.toLowerCase()
  );
  if (override) return override.treatAs === 'OFF';
  return isOffensive(player.position);
}

export function validateTrade(sideA, sideB) {
  const errors = [];
  const currentYear = YEARS[0];

  if (sideA.length === 0) errors.push('You must send at least one asset');
  if (sideB.length === 0) errors.push('You must receive at least one asset');

  // Players + current-year picks must balance as a combined total count
  const aCurrentCount =
    sideA.filter(a => a.type === 'player').length +
    sideA.filter(a => a.type === 'pick' && a.year === currentYear).length;
  const bCurrentCount =
    sideB.filter(a => a.type === 'player').length +
    sideB.filter(a => a.type === 'pick' && a.year === currentYear).length;

  if (aCurrentCount !== bCurrentCount) {
    errors.push(
      `Players and ${currentYear} picks must balance in total — Side A has ${aCurrentCount}, Side B has ${bCurrentCount}`
    );
  }

  // Future-year picks must be balanced pick-for-pick per year
  const futureYears = YEARS.filter(y => y !== currentYear);
  futureYears.forEach(year => {
    const aCount = sideA.filter(a => a.type === 'pick' && a.year === year).length;
    const bCount = sideB.filter(a => a.type === 'pick' && a.year === year).length;
    if (aCount !== bCount) {
      errors.push(`${year} picks must be balanced — Side A has ${aCount}, Side B has ${bCount}`);
    }
  });

  return { valid: errors.length === 0, errors };
}

export function calculateSlotImpact(sent, received, myTeam) {
  const sentPlayers = sent.filter(a => a.type === 'player');
  const receivedPlayers = received.filter(a => a.type === 'player');
  // Classify using the evaluating team's overrides so dual-position keepers
  // (e.g. Travis Hunter on a roster that uses him as DEF) count correctly.
  const classify = (p) => {
    if (!myTeam) return isOffensive(p.position);
    const first = (p.name || '').split(' ')[0] || '';
    const last = (p.name || '').split(' ').slice(1).join(' ') || '';
    return isOffensiveForTeam(
      { ...p, full_name: p.name, first_name: first, last_name: last },
      myTeam
    );
  };
  const sentOff = sentPlayers.filter(classify).length;
  const sentDef = sentPlayers.length - sentOff;
  const recvOff = receivedPlayers.filter(classify).length;
  const recvDef = receivedPlayers.length - recvOff;
  return {
    offenseBurned: Math.max(0, sentOff - recvOff),
    defenseBurned: Math.max(0, sentDef - recvDef),
  };
}

// Derive bonus-keeper players per roster from accepted trade history.
// Rule: if a roster RECEIVED more players than it SENT in a trade (i.e. traded
// picks for players), the "excess" received player(s) become bonus-locked
// keepers for that roster. If a bonus player is later traded away, they're
// removed from that roster's bonus list. No new bonus is created by even
// player-for-player swaps.
export function deriveBonusPlayers(teams, trades) {
  const bonus = {};
  (teams || []).forEach(t => { bonus[t.rosterId] = []; });

  (trades || [])
    .filter(t => t && t.status === 'accepted')
    .slice()
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    .forEach(trade => {
      const fromSent = (trade.fromAssets || []).filter(a => a.type === 'player');
      const toSent = (trade.toAssets || []).filter(a => a.type === 'player');
      const fromReceived = toSent;
      const toReceived = fromSent;

      // First: sent players leave each roster → drop them from bonus list
      fromSent.forEach(p => {
        bonus[trade.fromRosterId] = (bonus[trade.fromRosterId] || []).filter(id => id !== p.id);
      });
      toSent.forEach(p => {
        bonus[trade.toRosterId] = (bonus[trade.toRosterId] || []).filter(id => id !== p.id);
      });

      // Then: side with net player gain locks the "extra" received player(s)
      const fromNet = fromReceived.length - fromSent.length;
      if (fromNet > 0) {
        const extras = fromReceived.slice(-fromNet).map(p => p.id);
        bonus[trade.fromRosterId] = [
          ...(bonus[trade.fromRosterId] || []),
          ...extras.filter(id => !(bonus[trade.fromRosterId] || []).includes(id)),
        ];
      }
      const toNet = toReceived.length - toSent.length;
      if (toNet > 0) {
        const extras = toReceived.slice(-toNet).map(p => p.id);
        bonus[trade.toRosterId] = [
          ...(bonus[trade.toRosterId] || []),
          ...extras.filter(id => !(bonus[trade.toRosterId] || []).includes(id)),
        ];
      }
    });

  return bonus;
}

// Fire-and-forget Schefter-style Discord notification for an accepted trade.
// The actual webhook URL is held server-side as a Vercel env var and POSTed
// from /api/discord-trade — never exposed to the client bundle or git.
// Failures are swallowed; a down webhook never blocks the trade itself.
export async function notifyDiscordTrade(trade, teams) {
  try {
    if (!trade || !teams) return { ok: false, error: 'missing trade or teams' };
    const fromTeam = teams.find(t => t.rosterId === trade.fromRosterId);
    const toTeam = teams.find(t => t.rosterId === trade.toRosterId);
    const fromName = fromTeam?.teamName || fromTeam?.displayName || 'Unknown';
    const toName = toTeam?.teamName || toTeam?.displayName || 'Unknown';

    const resp = await fetch('/api/discord-trade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromTeam: fromName,
        toTeam: toName,
        fromAssets: trade.fromAssets,
        toAssets: trade.toAssets,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.warn('Discord trade notification failed:', resp.status, data);
      return { ok: false, status: resp.status, error: data.error, detail: data.detail };
    }
    return { ok: true };
  } catch (e) {
    console.warn('Discord trade notification failed:', e);
    return { ok: false, error: String(e?.message || e) };
  }
}

// Commissioner-facing sanity check — hits the serverless endpoint with a
// test payload and returns what actually happened so the UI can show a
// diagnostic message instead of silently failing.
export async function testDiscordWebhook() {
  try {
    const resp = await fetch('/api/discord-trade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ test: true }),
    });
    const data = await resp.json().catch(() => ({}));
    return {
      ok: resp.ok,
      status: resp.status,
      error: data.error,
      detail: data.detail,
    };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

// Commissioner-facing preview — fires the FULL trade-alert rendering (same
// Schefter-style @everyone message real trades send) but with entirely fake
// team/player/pick data. No real rosters, picks, trades, or keepers are
// touched — this hits /api/discord-trade directly with a synthetic payload
// so the commish can see exactly how the channel message will look before
// the real thing goes out. Team names are prefixed "TEST —" so nobody
// reading the channel mistakes it for an actual trade.
export async function sendTestTradeAlert() {
  try {
    const payload = {
      fromTeam: 'TEST — Example Team A',
      toTeam: 'TEST — Example Team B',
      fromAssets: [
        { type: 'player', name: 'Test RB (fake)', position: 'RB' },
        { type: 'pick', label: `${YEARS[0]} R2.05` },
      ],
      toAssets: [
        { type: 'player', name: 'Test WR (fake)', position: 'WR' },
        { type: 'pick', label: `${YEARS[0]} R1.08` },
      ],
    };
    const resp = await fetch('/api/discord-trade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    return {
      ok: resp.ok,
      status: resp.status,
      error: data.error,
      detail: data.detail,
    };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

// Compute pick ownership for every (year, round, originalRoster) slot
// by applying Sleeper's traded_picks first, then in-app accepted trades in order.
function buildOwnership(teams, tradedPicks, inAppTrades) {
  const ownership = {};
  teams.forEach(t => {
    YEARS.forEach(y => {
      for (let r = 1; r <= ROUNDS; r++) {
        ownership[`${y}_${r}_${t.rosterId}`] = t.rosterId;
      }
    });
  });

  (tradedPicks || []).forEach(tp => {
    const key = `${tp.season}_${tp.round}_${tp.originalRosterId}`;
    if (key in ownership) ownership[key] = tp.currentRosterId;
  });

  (inAppTrades || [])
    .filter(t => t.status === 'accepted')
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    .forEach(trade => {
      trade.fromAssets.filter(a => a.type === 'pick').forEach(pick => {
        const key = `${pick.year}_${pick.round}_${pick.originalRosterId ?? pick.originalPosition}`;
        if (key in ownership) ownership[key] = trade.toRosterId;
      });
      trade.toAssets.filter(a => a.type === 'pick').forEach(pick => {
        const key = `${pick.year}_${pick.round}_${pick.originalRosterId ?? pick.originalPosition}`;
        if (key in ownership) ownership[key] = trade.fromRosterId;
      });
    });

  return ownership;
}

// Given ownership map + rankings, produce teamAssets (players come from keepers).
function computeTeamAssets(teams, rankings, keepers, playerDB, ownership) {
  const teamAssets = {};
  teams.forEach(t => { teamAssets[t.rosterId] = { players: [], picks: [] }; });

  teams.forEach(t => {
    const keeperIds = keepers[t.rosterId] || [];
    teamAssets[t.rosterId].players = keeperIds.map(id => {
      const p = playerDB[id];
      return p ? {
        id, name: `${p.first_name} ${p.last_name}`,
        position: p.position, nflTeam: p.team, type: 'player',
      } : { id, name: `Unknown (${id})`, position: 'UNK', type: 'player' };
    });
  });

  const currentYear = YEARS[0];
  Object.entries(ownership).forEach(([key, currentOwner]) => {
    const [yearStr, roundStr, origStr] = key.split('_');
    const year = Number(yearStr);
    const round = Number(roundStr);
    const originalRosterId = Number(origStr);
    const isCurrentYear = year === currentYear;
    // Only the current draft year uses commissioner-assigned slot numbers.
    // Future-year picks carry only round + original-owner identity.
    const rank = isCurrentYear ? rankings[originalRosterId] : null;
    if (!teamAssets[currentOwner]) return;
    const slot = rank || null;
    const label = isCurrentYear
      ? (slot ? `${year} ${round}.${String(slot).padStart(2, '0')}` : `${year} R${round} (TBD)`)
      : `${year} R${round}`;
    teamAssets[currentOwner].picks.push({
      id: `pick_${year}_${round}_${originalRosterId}`,
      year, round,
      originalRosterId,
      currentRosterId: currentOwner,
      position: slot,
      originalPosition: slot,
      label,
      type: 'pick',
    });
  });

  teams.forEach(t => {
    teamAssets[t.rosterId].picks.sort((a, b) =>
      a.year - b.year || a.round - b.round || (a.position || 99) - (b.position || 99)
    );
  });

  return teamAssets;
}

const loadUser = () => {
  try {
    const s = localStorage.getItem('fantasy_currentUser');
    return s ? JSON.parse(s) : null;
  } catch { return null; }
};

const saveUser = (u) => {
  try {
    if (u) localStorage.setItem('fantasy_currentUser', JSON.stringify(u));
    else localStorage.removeItem('fantasy_currentUser');
  } catch {}
};

// Seconds on the clock per round. Rounds 1-4 get 120s; rounds 5+ get 60s.
export function clockSecondsForRound(round) {
  return round <= 4 ? 120 : 60;
}

// Expand current-year picks out of teamAssets into a linear draft board.
// Each entry: { pickIndex, round, slot, originalRosterId, currentRosterId }.
// Linear (non-snake): slot 1 picks first every round, slot N picks last
// every round. Only picks with a commissioner-assigned slot
// (pick.position != null) are included — slotless picks are skipped so the
// draft doesn't try to run them before the commissioner finishes assigning
// positions.
export function computeDraftOrder(teams, teamAssets, draftPositions) {
  const currentYear = YEARS[0];
  const picksFlat = [];
  Object.values(teamAssets || {}).forEach(ta => {
    (ta?.picks || []).forEach(p => {
      if (p.year === currentYear && p.position != null) picksFlat.push(p);
    });
  });
  const numSlots = teams.length || 12;
  const order = [];
  for (let round = 1; round <= ROUNDS; round++) {
    for (let slot = 1; slot <= numSlots; slot++) {
      const pick = picksFlat.find(p => p.round === round && p.position === slot);
      if (!pick) continue;
      order.push({
        round,
        slot,
        originalRosterId: pick.originalRosterId,
        currentRosterId: pick.currentRosterId,
        pickIndex: order.length,
      });
    }
  }
  return order;
}

// Walk the draft order in pick-by-pick order and tag each slot. Output is
// an array the same length as `draftOrder`, with each entry carrying:
//   - status: 'made' | 'pending' | 'skipped'
//   - pick:   the matching real pick (only when status === 'made')
// 'made' means a real pick lives at this slot. 'pending' means the slot is
// still draftable — its owner is below the roster cap WHEN draft order
// reaches them. 'skipped' means the owner is at the roster cap by the time
// the draft would arrive at this slot, so the live draft fast-forwards
// past it. The simulation increments per-team counts as it walks; both
// already-made picks and projected pending picks count toward the cap, so
// future slots resolve correctly.
//
// Used by the live draft to (a) find the next slot on the clock, (b) grey
// out skipped cells in the draft board UI, and (c) decide when the draft
// is actually finished (no remaining 'pending' entries).
export function projectDraftOrder(draftOrder, picks, keepers, teams, bonusPlayers) {
  const counts = {};
  (teams || []).forEach(t => {
    // Keepers + bonus-locked keepers (deduped). Some bonus IDs are also in
    // `keepers` post-setKeepers; the Set dedupes either way so the count is
    // correct whether the merge has been persisted or not.
    const merged = new Set([
      ...(keepers?.[t.rosterId] || []),
      ...(bonusPlayers?.[t.rosterId] || []),
    ]);
    counts[t.rosterId] = merged.size;
  });
  const madeByCell = new Map();
  (picks || []).forEach(p => {
    if (!p) return;
    madeByCell.set(`${p.round}_${p.slot}`, p);
  });

  const projection = [];
  (draftOrder || []).forEach(slot => {
    const key = `${slot.round}_${slot.slot}`;
    const owner = slot.currentRosterId;
    const realPick = madeByCell.get(key);
    if (realPick) {
      // Count the pick against the team that actually made it. After an
      // in-draft trade the slot's current owner can differ from the drafter.
      const drafter = realPick.rosterId ?? owner;
      counts[drafter] = (counts[drafter] || 0) + 1;
      projection.push({ ...slot, status: 'made', pick: realPick });
      return;
    }
    if ((counts[owner] || 0) >= ROSTER_SIZE_LIMIT) {
      projection.push({ ...slot, status: 'skipped' });
      return;
    }
    // Pending — model this team taking the slot so future slots project
    // correctly against the same cap.
    counts[owner] = (counts[owner] || 0) + 1;
    projection.push({ ...slot, status: 'pending' });
  });
  return projection;
}

// Current-year picks that have already been used in the draft (trial or
// real). Keyed `${round}_${slot}` — the same key the draft board uses.
export function usedPickKeys(draftState) {
  const s = new Set();
  (draftState?.picks || []).forEach(p => { if (p) s.add(`${p.round}_${p.slot}`); });
  return s;
}

// A pick asset is "used" once a player has been drafted with it. Used picks
// can't be traded any more.
export function isPickUsed(pick, draftState) {
  if (!pick || pick.type !== 'pick' || pick.year !== YEARS[0] || pick.position == null) return false;
  return usedPickKeys(draftState).has(`${pick.round}_${pick.position}`);
}

// Re-check that every asset in a trade still belongs to the side sending it.
// Pending trades can go stale: the same player or pick may have moved in
// another trade, or a pick may have been used in the draft since.
function staleTradeErrors(state, fromRosterId, toRosterId, fromAssets, toAssets) {
  const errors = [];
  const check = (assets, rosterId) => {
    const team = state.teams.find(t => t.rosterId === rosterId);
    const name = team?.teamName || 'That team';
    const keepers = state.keepers[rosterId] || [];
    const owned = new Set((state.teamAssets[rosterId]?.picks || []).map(p => p.id));
    assets.forEach(a => {
      if (a.type === 'player' && !keepers.includes(a.id)) {
        errors.push(`${a.name} is no longer one of ${name}'s keepers`);
      }
      if (a.type === 'pick') {
        if (!owned.has(a.id)) errors.push(`${name} no longer owns ${a.label}`);
        else if (isPickUsed(a, state.draftState)) errors.push(`${a.label} has already been used in the draft`);
      }
    });
  };
  check(fromAssets || [], fromRosterId);
  check(toAssets || [], toRosterId);

  // A full team can't trade a leftover pick for one more player.
  const playerCount = assets => (assets || []).filter(a => a.type === 'player').length;
  const checkRoom = (rosterId, sent, received) => {
    const gain = playerCount(received) - playerCount(sent);
    if (gain <= 0) return;
    const kept = new Set([...(state.keepers[rosterId] || []), ...(state.bonusPlayers?.[rosterId] || [])]).size;
    const drafted = (state.draftState?.picks || []).filter(p => p.rosterId === rosterId).length;
    const total = kept + drafted + gain;
    if (total > ROSTER_SIZE_LIMIT) {
      const name = state.teams.find(t => t.rosterId === rosterId)?.teamName || 'That team';
      errors.push(`${name} would have ${total} players. The limit is ${ROSTER_SIZE_LIMIT}.`);
    }
  };
  checkRoom(fromRosterId, fromAssets, toAssets);
  checkRoom(toRosterId, toAssets, fromAssets);
  return errors;
}

const EMPTY_LOTTERY = {
  // Chance (in %) of winning the #1 pick for the teams in draft slots
  // 1..4, i.e. the teams that finished 12th, 11th, 10th and 9th.
  odds: [50, 25, 15, 10],
  participants: [], // rosterIds snapshot, in pre-lottery slot order (slot 1 first)
  results: [],      // rosterIds in drawn order: results[0] gets pick 1
  spin: null,       // { pick, winner, rotation, segments, at } — drives the wheel on every screen
  applied: false,   // true once results were written to the draft order
};

export const LOTTERY_SIZE = 4;
export const LOTTERY_SPIN_MS = 7000;

// Who currently holds a team's own pick in a given round of the current
// draft (it may have been traded). Returns a rosterId or null.
export function pickHolder(teamAssets, originalRosterId, round = 1) {
  for (const ta of Object.values(teamAssets || {})) {
    const p = (ta?.picks || []).find(x => x.year === YEARS[0] && x.round === round && x.originalRosterId === originalRosterId);
    if (p) return p.currentRosterId;
  }
  return null;
}

// Probability that each participant lands each pick, for a sequential draw
// where the next pick is drawn from the remaining teams in proportion to
// their odds. Returns matrix[participantIndex][pickIndex].
export function lotteryProbabilities(odds) {
  const n = odds.length;
  const m = Array.from({ length: n }, () => Array(n).fill(0));
  const walk = (remaining, pickIdx, prob) => {
    if (remaining.length === 0) return;
    const total = remaining.reduce((sum, i) => sum + Math.max(0, odds[i]), 0);
    remaining.forEach(i => {
      const w = total > 0 ? Math.max(0, odds[i]) / total : 1 / remaining.length;
      if (w === 0) return;
      m[i][pickIdx] += prob * w;
      walk(remaining.filter(x => x !== i), pickIdx + 1, prob * w);
    });
  };
  walk(Array.from({ length: n }, (_, i) => i), 0, 1);
  return m;
}

function secureRandom() {
  try {
    const a = new Uint32Array(1);
    window.crypto.getRandomValues(a);
    return a[0] / 4294967296;
  } catch {
    return Math.random();
  }
}

const EMPTY_DRAFT_STATE = {
  isActive: false,
  isTrial: false,
  currentPickStartTime: null,
  picks: [], // [{ pickIndex, round, slot, rosterId, playerId, timestamp, wasAuto }]
  startedAt: null,
  endedAt: null,
  timeouts: null, // see utils/tradeTimeouts.js; null until the database has the column
  version: 0, // bumped by the database on every save (see supabase_draft_sync_2027.sql)
};

// Database row -> app shape for the live draft.
function rowToDraftState(row) {
  if (!row) return EMPTY_DRAFT_STATE;
  return {
    isActive: !!row.is_active,
    isTrial: !!row.is_trial,
    currentPickStartTime: row.current_pick_start_time ? new Date(row.current_pick_start_time).getTime() : null,
    picks: row.picks || [],
    startedAt: row.started_at ? new Date(row.started_at).getTime() : null,
    endedAt: row.ended_at ? new Date(row.ended_at).getTime() : null,
    timeouts: row.timeouts ? { left: row.timeouts.left || {}, pause: row.timeouts.pause || null } : null,
    version: Number(row.version) || 0,
  };
}

function draftStateToRow(d) {
  return {
    id: 1,
    is_active: !!d.isActive,
    is_trial: !!d.isTrial,
    current_pick_start_time: d.currentPickStartTime ? new Date(d.currentPickStartTime).toISOString() : null,
    picks: d.picks || [],
    started_at: d.startedAt ? new Date(d.startedAt).toISOString() : null,
    ended_at: d.endedAt ? new Date(d.endedAt).toISOString() : null,
    // Only once the column exists: sending an unknown column fails the save.
    ...(d.timeouts ? { timeouts: d.timeouts } : {}),
  };
}

// Patch that ends any running trade timeout, for changes that restart the clock.
const endPause = timeouts => (timeouts ? { timeouts: { ...timeouts, pause: null } } : {});

// ---- Live sync plumbing (module scope: one realtime channel per tab) ----
let syncChannel = null;
let hydrateSeq = 0;
let hydrateTimer = null;
// null = unknown, true = versioned save function exists, false = fall back to plain upsert
let casAvailable = null;

// For a real (non-trial) draft, drafted players are added to the picking
// team's active roster so the rest of the app (Keepers list, LeaguePage,
// CSV roster export) reflects what the team actually holds post-draft.
// Trial-mode picks stay out — they're simulation-only.
function applyDraftPicksToTeams(baseTeams, draftState) {
  if (!draftState || draftState.isTrial || !(draftState.picks?.length)) return baseTeams;
  const byRoster = new Map();
  draftState.picks.forEach(p => {
    if (!p?.rosterId || !p?.playerId) return;
    if (!byRoster.has(p.rosterId)) byRoster.set(p.rosterId, []);
    byRoster.get(p.rosterId).push(p.playerId);
  });
  return baseTeams.map(t => {
    const extras = byRoster.get(t.rosterId);
    if (!extras || extras.length === 0) return t;
    const merged = new Set(t.players || []);
    extras.forEach(id => merged.add(id));
    return { ...t, players: Array.from(merged) };
  });
}

const useStore = create((set, get) => ({
  teams: [],
  // Sleeper-sourced raw roster snapshot. Never mutated after load; `teams`
  // is derived from `_baseTeams` plus any in-app augmentation (currently
  // just drafted players for non-trial drafts).
  _baseTeams: [],
  playerDB: {},
  tradedPicks: [],
  leagueLoaded: false,
  supabaseLoaded: false,

  currentUser: loadUser(),
  draftPositions: {},
  // What's in the database. `keepers` and `slotsBurned` are these plus any
  // trial trades (see utils/trialTrades.js), and are what screens should read.
  savedKeepers: {},
  savedSlotsBurned: {},
  keepers: {},
  slotsBurned: {},
  bonusPlayers: {},
  trades: [],
  mockDrafts: {},
  // Named snapshots of a manager's mock board. Keyed by rosterId →
  // [{ id, name, picks, createdAt, updatedAt }, ...]. The PIN that
  // gates MockDraftPage / DraftQueuePage still lives in the per-roster
  // `mockDrafts[rosterId].pinHash` row — saves don't carry their own
  // PIN, since they're already inside the gated surface.
  savedMockDrafts: {},
  teamAssets: {},
  draftState: EMPTY_DRAFT_STATE,
  draftOrder: [],
  // Per-manager ordered queue of player IDs. Used as the auto-pick fallback
  // when a manager times out on the clock — we walk their queue in order
  // and pick the first player who hasn't already been drafted or kept.
  // Map of rosterId (number) → ordered array of player ID strings.
  draftQueues: {},
  lottery: EMPTY_LOTTERY,
  // Live-draft meme overlays: { [playerId]: { tier, title, message, stat } }
  // Computed once per app session from the league's own Sleeper transaction
  // and matchup history. When a player in this map gets drafted live, the
  // big-flash swaps its default styling for the tier's custom colors +
  // message. Trial drafts are unaffected (meme skipped for those).
  memePicks: {},
  memePicksLoaded: false,

  setLeagueData: (teams, playerDB, tradedPicks) => {
    set({
      _baseTeams: teams,
      teams,
      playerDB,
      tradedPicks: tradedPicks || [],
      leagueLoaded: true,
    });
    get().rebuildAssets();
  },

  // Pull meme-tier special picks (player-keyed) once per session. Non-
  // blocking — the draft flash falls back to the regular overlay if this
  // fails or hasn't completed yet, so it's safe to fire-and-forget right
  // after the league loads.
  loadMemePicks: async () => {
    if (get().memePicksLoaded) return;
    try {
      const picks = await fetchMemePicks(LEAGUE_ID);
      set({ memePicks: picks || {}, memePicksLoaded: true });
    } catch (e) {
      console.warn('memePicks load failed:', e);
      // Mark loaded so we don't retry on every render. Next page reload
      // (after the 12h cache expires or is cleared) tries again.
      set({ memePicksLoaded: true });
    }
  },

  rebuildAssets: () => {
    const state = get();
    const baseTeams = state._baseTeams.length ? state._baseTeams : state.teams;
    if (!baseTeams.length) return;
    // Fold any drafted players into rosters up front so ownership, assets,
    // and keepers UI all see the same post-draft team shapes.
    const teams = applyDraftPicksToTeams(baseTeams, state.draftState);

    const trades = settleTrialTrades(state.trades, state.draftState);
    const { keepers, slotsBurned } = withTrialTrades(state.savedKeepers, state.savedSlotsBurned, trades);

    const ownership = buildOwnership(teams, state.tradedPicks, trades);
    const bonusPlayers = deriveBonusPlayers(teams, trades);

    // Auto-include bonus players in each roster's keepers list (they are locked).
    const mergedKeepers = { ...keepers };
    Object.entries(bonusPlayers).forEach(([rid, ids]) => {
      const current = new Set(mergedKeepers[rid] || []);
      (ids || []).forEach(id => current.add(id));
      mergedKeepers[rid] = Array.from(current);
    });

    const teamAssets = computeTeamAssets(teams, state.draftPositions, mergedKeepers, state.playerDB, ownership);
    const draftOrder = computeDraftOrder(teams, teamAssets, state.draftPositions);
    set({ teams, trades, keepers, slotsBurned, bonusPlayers, teamAssets, draftOrder });
  },

  hydrateFromSupabase: async () => {
    // Several reloads can be in flight at once; only the newest may write,
    // so an older, slower reply can never overwrite newer data.
    const seq = ++hydrateSeq;
    try {
      const [r, k, sb, tr, md, ds, dq, smd, lt] = await Promise.all([
        supabase.from(TABLES.rankings).select('*'),
        supabase.from(TABLES.keepers).select('*'),
        supabase.from(TABLES.slotsBurned).select('*'),
        supabase.from(TABLES.trades).select('*').order('created_at', { ascending: false }),
        supabase.from(TABLES.mockDrafts).select('*'),
        supabase.from(TABLES.draftState).select('*').eq('id', 1).maybeSingle(),
        supabase.from(TABLES.draftQueues).select('*'),
        supabase.from(TABLES.savedMockDrafts).select('*').order('created_at', { ascending: false }),
        supabase.from(TABLES.lottery).select('*').eq('id', 1).maybeSingle(),
      ]);
      // A failed read comes back empty. Keep what's on screen and try again,
      // or a wifi blip mid-draft would clear everyone's keepers and the order.
      const failed = [r, k, sb, tr, ds].find(res => res.error);
      if (failed) throw failed.error;

      const draftPositions = {};
      (r.data || []).forEach(row => { draftPositions[row.roster_id] = row.rank; });

      const keepers = {};
      (k.data || []).forEach(row => { keepers[row.roster_id] = row.player_ids || []; });

      const slotsBurned = {};
      (sb.data || []).forEach(row => {
        slotsBurned[row.roster_id] = { offense: row.offense || 0, defense: row.defense || 0 };
      });

      const trades = (tr.data || []).map(row => ({
        id: row.id,
        fromRosterId: row.from_roster_id,
        toRosterId: row.to_roster_id,
        fromAssets: row.from_assets,
        toAssets: row.to_assets,
        status: row.status === 'trial' ? 'cancelled' : row.status, // rebuildAssets turns running trials on
        trial: row.status === 'trial',
        timestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
        fromSlotImpact: row.from_slot_impact,
        toSlotImpact: row.to_slot_impact,
      }));

      const mockDrafts = {};
      (md.data || []).forEach(row => {
        const all = row.picks || [];
        // mockTrade entries and pick entries share the JSONB array
        const mockTrades = all.filter(p => p && p.type === 'mockTrade');
        mockDrafts[row.roster_id] = {
          pinHash: row.pin_hash,
          picks: all, // keep raw for round-trip writes
          mockTrades,
        };
      });

      if (seq !== hydrateSeq) return; // a newer reload already started
      const fetchedDraft = rowToDraftState(ds?.data);
      // Never step the live draft backwards: keep ours if it's newer.
      const draftState = fetchedDraft.version < (get().draftState.version || 0) ? get().draftState : fetchedDraft;

      const draftQueues = {};
      (dq?.data || []).forEach(row => {
        draftQueues[row.roster_id] = row.player_ids || [];
      });

      // Group named saved drafts by owner so the UI can grab a manager's
      // own list with a single key lookup. Privacy: the page only ever
      // reads savedMockDrafts[currentUser.rosterId], and the PIN gate
      // around the page keeps everyone else out.
      const savedMockDrafts = {};
      (smd?.data || []).forEach(row => {
        const list = savedMockDrafts[row.roster_id] || [];
        list.push({
          id: row.id,
          rosterId: row.roster_id,
          name: row.name,
          picks: row.picks || [],
          createdAt: row.created_at ? new Date(row.created_at).getTime() : 0,
          updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : 0,
        });
        savedMockDrafts[row.roster_id] = list;
      });
      // Newest first within each manager's list
      Object.values(savedMockDrafts).forEach(list =>
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      );

      const lottery = lt?.data
        ? {
            odds: Array.isArray(lt.data.odds) && lt.data.odds.length === LOTTERY_SIZE ? lt.data.odds : EMPTY_LOTTERY.odds,
            participants: lt.data.participants || [],
            results: lt.data.results || [],
            spin: lt.data.spin || null,
            applied: !!lt.data.applied,
          }
        : EMPTY_LOTTERY;

      set({ draftPositions, savedKeepers: keepers, savedSlotsBurned: slotsBurned, trades, mockDrafts, savedMockDrafts, draftState, draftQueues, lottery, supabaseLoaded: true });
      get().rebuildAssets();
    } catch (e) {
      console.error('Supabase hydration failed:', e);
      set({ supabaseLoaded: true });
      get().scheduleHydrate(5000);
    }
  },

  // Apply a draft_state row from any source (realtime, broadcast, save
  // result, poll). Older versions are ignored, so delivery order can't
  // matter and the same update arriving twice is harmless.
  _applyDraftRow: (row) => {
    if (!row) return;
    const incoming = rowToDraftState(row);
    const current = get().draftState;
    if (incoming.version < (current.version || 0)) return;
    if (incoming.version === current.version && (incoming.picks || []).length === (current.picks || []).length
      && incoming.isActive === current.isActive && incoming.currentPickStartTime === current.currentPickStartTime
      && JSON.stringify(incoming.timeouts) === JSON.stringify(current.timeouts)) return;
    set({ draftState: incoming });
    get().rebuildAssets();
  },

  // Re-read just the draft row (one small request) and apply it if newer.
  // Returns whether the read worked.
  refreshDraftState: async () => {
    const { data, error } = await supabase.from(TABLES.draftState).select('*').eq('id', 1).maybeSingle();
    if (data) get()._applyDraftRow(data);
    return !error;
  },

  // Coalesce bursts of changes (e.g. someone dragging their queue) into one reload.
  scheduleHydrate: (delay = 250) => {
    clearTimeout(hydrateTimer);
    hydrateTimer = setTimeout(() => get().hydrateFromSupabase(), delay);
  },

  subscribeToSupabase: () => {
    const reload = () => get().scheduleHydrate();
    const channel = supabase
      .channel('fantasy-realtime', { config: { broadcast: { self: false } } })
      // Live draft: use the row in the message directly, no extra round trip.
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.draftState }, (payload) => {
        if (payload.new && payload.new.id === 1) get()._applyDraftRow(payload.new);
        else get().refreshDraftState();
      })
      // Fastest path: the saving screen pushes the new row to everyone.
      .on('broadcast', { event: 'draft_state' }, ({ payload }) => get()._applyDraftRow(payload))
      .on('broadcast', { event: 'lottery' }, () => reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.rankings }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.keepers }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.slotsBurned }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.trades }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.mockDrafts }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.savedMockDrafts }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.draftQueues }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.lottery }, () => get().scheduleHydrate(60))
      .subscribe((status) => {
        // Joined or re-joined after a dropped connection: catch up on
        // anything we missed while disconnected.
        if (status === 'SUBSCRIBED') get().scheduleHydrate(0);
      });
    syncChannel = channel;

    // Phones sleep and drop sockets. When the app comes back to the
    // foreground or the network returns, reload immediately.
    const onWake = () => { if (document.visibilityState === 'visible') get().scheduleHydrate(0); };
    const onOnline = () => get().scheduleHydrate(0);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onWake);

    // Safety net while the draft is live: re-check the draft row every 10s.
    const poll = setInterval(() => {
      if (get().draftState.isActive && document.visibilityState === 'visible') get().refreshDraftState();
    }, 10000);

    return () => {
      clearInterval(poll);
      clearTimeout(hydrateTimer);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onWake);
      syncChannel = null;
      supabase.removeChannel(channel);
    };
  },

  setCurrentUser: (rosterId, isCommissioner = false) => {
    const u = { rosterId, isCommissioner };
    saveUser(u);
    set({ currentUser: u });
  },
  logout: () => { saveUser(null); set({ currentUser: null }); },

  setDraftPosition: async (rosterId, position) => {
    const pos = Number(position);
    const existing = get().draftPositions;
    const conflictEntry = Object.entries(existing).find(
      ([rid, p]) => p === pos && Number(rid) !== rosterId
    );

    const newPositions = { ...existing, [rosterId]: pos };
    const writes = [{ roster_id: rosterId, rank: pos }];

    if (conflictEntry) {
      const conflictId = Number(conflictEntry[0]);
      const oldPos = existing[rosterId];
      if (oldPos) {
        newPositions[conflictId] = oldPos;
        writes.push({ roster_id: conflictId, rank: oldPos });
      } else {
        delete newPositions[conflictId];
        await supabase.from(TABLES.rankings).delete().eq('roster_id', conflictId);
      }
    }

    set({ draftPositions: newPositions });
    get().rebuildAssets();
    await supabase.from(TABLES.rankings).upsert(writes);
  },

  setAllDraftPositions: async (positions) => {
    set({ draftPositions: positions });
    get().rebuildAssets();
    const rows = Object.entries(positions).map(([rid, rank]) => ({
      roster_id: Number(rid), rank: Number(rank),
    }));
    await supabase.from(TABLES.rankings).upsert(rows);
  },

  // Keepers are locked once the real (non-trial) draft has started.
  keepersLocked: () => {
    const ds = get().draftState;
    return !!(ds?.startedAt && !ds?.isTrial);
  },

  setKeepers: async (rosterId, playerIds) => {
    if (get().keepersLocked()) return;
    // Bonus-locked players must always remain in the keepers list.
    const bonusIds = get().bonusPlayers[rosterId] || [];
    // Leave out what a trial trade moved, in both directions.
    const saved = get().savedKeepers[rosterId] || [];
    const shown = get().keepers[rosterId] || [];
    const wanted = new Set([...(playerIds || []), ...bonusIds]);
    const merged = [
      ...saved.filter(id => wanted.has(id) || !shown.includes(id)),
      ...[...wanted].filter(id => !saved.includes(id) && !shown.includes(id)),
    ];
    set(s => ({ savedKeepers: { ...s.savedKeepers, [rosterId]: merged } }));
    get().rebuildAssets();
    await supabase.from(TABLES.keepers).upsert({ roster_id: rosterId, player_ids: merged });
  },

  getMaxKeeperSlots: (rosterId) => {
    const burned = get().slotsBurned[rosterId] || { offense: 0, defense: 0 };
    const bonusIds = get().bonusPlayers[rosterId] || [];
    const playerDB = get().playerDB;
    const team = get().teams.find(t => t.rosterId === rosterId);
    let bonusOffense = 0;
    let bonusDefense = 0;
    bonusIds.forEach(id => {
      const p = playerDB[id];
      if (!p) return;
      if (isOffensiveForTeam(p, team)) bonusOffense += 1;
      else bonusDefense += 1;
    });
    return {
      offense: Math.max(0, BASE_OFFENSE_KEEPERS - burned.offense),
      defense: Math.max(0, BASE_DEFENSE_KEEPERS - burned.defense),
      bonusOffense,
      bonusDefense,
    };
  },

  // Player IDs that are bonus-locked for this roster (cannot be toggled off).
  getBonusPlayerIds: (rosterId) => get().bonusPlayers[rosterId] || [],

  proposeTrade: async (fromRosterId, toRosterId, fromAssets, toAssets) => {
    const validation = validateTrade(fromAssets, toAssets);
    if (!validation.valid) return { success: false, errors: validation.errors };

    const { keepers } = get();
    const fromKeepers = keepers[fromRosterId] || [];
    const toKeepers = keepers[toRosterId] || [];
    const fromPlayers = fromAssets.filter(a => a.type === 'player');
    const toPlayers = toAssets.filter(a => a.type === 'player');

    for (const p of fromPlayers) {
      if (!fromKeepers.includes(p.id)) {
        return { success: false, errors: [`${p.name} is not in your keeper list`] };
      }
    }
    for (const p of toPlayers) {
      if (!toKeepers.includes(p.id)) {
        return { success: false, errors: [`${p.name} is not in their keeper list`] };
      }
    }

    const staleErrors = staleTradeErrors(get(), fromRosterId, toRosterId, fromAssets, toAssets);
    if (staleErrors.length) return { success: false, errors: staleErrors };

    const fromTeam = get().teams.find(t => t.rosterId === fromRosterId);
    const toTeam = get().teams.find(t => t.rosterId === toRosterId);
    const trade = {
      id: `trade_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      fromRosterId, toRosterId, fromAssets, toAssets,
      status: 'pending', timestamp: Date.now(),
      fromSlotImpact: calculateSlotImpact(fromAssets, toAssets, fromTeam),
      toSlotImpact: calculateSlotImpact(toAssets, fromAssets, toTeam),
    };
    set(s => ({ trades: [trade, ...s.trades] }));

    await supabase.from(TABLES.trades).insert({
      id: trade.id,
      from_roster_id: trade.fromRosterId,
      to_roster_id: trade.toRosterId,
      from_assets: trade.fromAssets,
      to_assets: trade.toAssets,
      status: trade.status,
      from_slot_impact: trade.fromSlotImpact,
      to_slot_impact: trade.toSlotImpact,
    });

    return { success: true, trade };
  },

  // Answer an offer with a changed version of it. The new offer goes out
  // first, so a failed send leaves the original one to answer.
  counterTrade: async (tradeId, myAssets, theirAssets) => {
    const original = get().trades.find(t => t.id === tradeId);
    if (original?.status !== 'pending') return { success: false, errors: ['That offer is no longer open.'] };
    const sent = await get().proposeTrade(original.toRosterId, original.fromRosterId, myAssets, theirAssets);
    if (!sent.success) return sent;
    if (get().trades.find(t => t.id === tradeId)?.status === 'pending') await get().updateTradeStatus(tradeId, 'rejected');
    return sent;
  },

  updateTradeStatus: async (tradeId, status) => {
    const trade = get().trades.find(t => t.id === tradeId);
    if (!trade) return;

    if (status === 'accepted') {
      return get().executeTrade(tradeId);
    }

    set(s => ({
      trades: s.trades.map(t => t.id === tradeId ? { ...t, status } : t),
    }));
    await supabase.from(TABLES.trades).update({ status, updated_at: new Date().toISOString() }).eq('id', tradeId);
    return { success: true };
  },

  executeTrade: async (tradeId) => {
    // The draft decides whether this trade is real or practice, and a phone
    // that just woke up can be behind, so check before moving anything.
    const wasTrial = isTrialDraft(get().draftState);
    if (!await get().refreshDraftState()) {
      return { success: false, errors: ['Couldn’t check the draft. Check your connection and try again.'] };
    }
    const state = get();
    if (isTrialDraft(state.draftState) !== wasTrial) {
      return { success: false, errors: [wasTrial
        ? 'The trial draft just ended, so this trade would now be real. Accept again if you want it.'
        : 'A trial draft just started, so this trade would now be practice. Accept again if you want it.'] };
    }
    const trade = state.trades.find(t => t.id === tradeId);
    if (!trade) return { success: false, errors: ['Trade not found'] };
    if (trade.status !== 'pending') return { success: false, errors: [`This trade is already ${trade.status}`] };

    // A pending trade can go stale (assets moved in another trade, or a pick
    // was used in the draft). Cancel it instead of double-moving assets.
    const stale = staleTradeErrors(state, trade.fromRosterId, trade.toRosterId, trade.fromAssets, trade.toAssets);
    if (stale.length) {
      set(s => ({ trades: s.trades.map(t => t.id === tradeId ? { ...t, status: 'cancelled' } : t) }));
      await supabase.from(TABLES.trades).update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', tradeId);
      return { success: false, errors: ['This trade is no longer valid and was cancelled.', ...stale] };
    }

    if (isTrialDraft(state.draftState)) {
      set(s => ({ trades: s.trades.map(t => t.id === tradeId ? { ...t, status: 'accepted', trial: true } : t) }));
      get().rebuildAssets();
      await supabase.from(TABLES.trades).update({ status: 'trial', updated_at: new Date().toISOString() }).eq('id', tradeId);
      return { success: true, trial: true };
    }

    // Update keepers: transfer players
    const newKeepers = { ...state.keepers };
    const fromKeepers = [...(newKeepers[trade.fromRosterId] || [])];
    const toKeepers = [...(newKeepers[trade.toRosterId] || [])];

    trade.fromAssets.filter(a => a.type === 'player').forEach(p => {
      const i = fromKeepers.indexOf(p.id);
      if (i >= 0) fromKeepers.splice(i, 1);
      if (!toKeepers.includes(p.id)) toKeepers.push(p.id);
    });
    trade.toAssets.filter(a => a.type === 'player').forEach(p => {
      const i = toKeepers.indexOf(p.id);
      if (i >= 0) toKeepers.splice(i, 1);
      if (!fromKeepers.includes(p.id)) fromKeepers.push(p.id);
    });

    newKeepers[trade.fromRosterId] = fromKeepers;
    newKeepers[trade.toRosterId] = toKeepers;

    // Update slots burned
    const fromBurned = state.slotsBurned[trade.fromRosterId] || { offense: 0, defense: 0 };
    const toBurned = state.slotsBurned[trade.toRosterId] || { offense: 0, defense: 0 };
    const fromTeamForImpact = state.teams.find(t => t.rosterId === trade.fromRosterId);
    const toTeamForImpact = state.teams.find(t => t.rosterId === trade.toRosterId);
    const fromImpact = trade.fromSlotImpact || calculateSlotImpact(trade.fromAssets, trade.toAssets, fromTeamForImpact);
    const toImpact = trade.toSlotImpact || calculateSlotImpact(trade.toAssets, trade.fromAssets, toTeamForImpact);

    const newSlotsBurned = {
      ...state.slotsBurned,
      [trade.fromRosterId]: {
        offense: fromBurned.offense + fromImpact.offenseBurned,
        defense: fromBurned.defense + fromImpact.defenseBurned,
      },
      [trade.toRosterId]: {
        offense: toBurned.offense + toImpact.offenseBurned,
        defense: toBurned.defense + toImpact.defenseBurned,
      },
    };

    set(s => ({
      savedKeepers: newKeepers,
      savedSlotsBurned: newSlotsBurned,
      trades: s.trades.map(t => t.id === tradeId ? { ...t, status: 'accepted' } : t),
    }));
    get().rebuildAssets();

    await Promise.all([
      supabase.from(TABLES.trades).update({ status: 'accepted', updated_at: new Date().toISOString() }).eq('id', tradeId),
      supabase.from(TABLES.keepers).upsert([
        { roster_id: trade.fromRosterId, player_ids: newKeepers[trade.fromRosterId] },
        { roster_id: trade.toRosterId, player_ids: newKeepers[trade.toRosterId] },
      ]),
      supabase.from(TABLES.slotsBurned).upsert([
        { roster_id: trade.fromRosterId, ...newSlotsBurned[trade.fromRosterId] },
        { roster_id: trade.toRosterId, ...newSlotsBurned[trade.toRosterId] },
      ]),
    ]);

    // Schefter-style Discord alert (fire-and-forget)
    notifyDiscordTrade(trade, state.teams);
    return { success: true };
  },

  saveMockDraft: async (rosterId, pinHash, picks) => {
    set(s => ({
      mockDrafts: {
        ...s.mockDrafts,
        [rosterId]: { pinHash, picks, mockTrades: [] },
      },
    }));
    await supabase.from(TABLES.mockDrafts).upsert({
      roster_id: rosterId, pin_hash: pinHash, picks,
    });
  },

  updateMockDraftPicks: async (rosterId, picks) => {
    const mock = get().mockDrafts[rosterId];
    if (!mock) return;
    set(s => ({ mockDrafts: { ...s.mockDrafts, [rosterId]: { ...mock, picks } } }));
    await supabase.from(TABLES.mockDrafts).update({
      picks, updated_at: new Date().toISOString(),
    }).eq('roster_id', rosterId);
  },

  // Hypothetical trades live only inside a user's mock draft board. They do
  // NOT change real keepers / pick ownership — they just re-shade the mock
  // draft slots so the user can see "what if A traded B's pick to C?"
  // Persisted by stuffing mockTrade-typed entries into the mockDrafts.picks
  // JSONB column (no schema change).
  addMockTrade: async (rosterId, mockTrade) => {
    const mock = get().mockDrafts[rosterId];
    if (!mock) return;
    const entry = { ...mockTrade, type: 'mockTrade' };
    const picks = [...(mock.picks || []), entry];
    set(s => ({ mockDrafts: { ...s.mockDrafts, [rosterId]: { ...mock, picks } } }));
    await supabase.from(TABLES.mockDrafts).update({
      picks, updated_at: new Date().toISOString(),
    }).eq('roster_id', rosterId);
  },

  removeMockTrade: async (rosterId, mockTradeId) => {
    const mock = get().mockDrafts[rosterId];
    if (!mock) return;
    const picks = (mock.picks || []).filter(
      p => !(p && p.type === 'mockTrade' && p.id === mockTradeId)
    );
    set(s => ({ mockDrafts: { ...s.mockDrafts, [rosterId]: { ...mock, picks } } }));
    await supabase.from(TABLES.mockDrafts).update({
      picks, updated_at: new Date().toISOString(),
    }).eq('roster_id', rosterId);
  },

  clearMockDraftPicks: async (rosterId) => {
    const mock = get().mockDrafts[rosterId];
    if (!mock) return;
    set(s => ({ mockDrafts: { ...s.mockDrafts, [rosterId]: { ...mock, picks: [] } } }));
    await supabase.from(TABLES.mockDrafts).update({
      picks: [], updated_at: new Date().toISOString(),
    }).eq('roster_id', rosterId);
  },

  deleteMockDraft: async (rosterId) => {
    const newMocks = { ...get().mockDrafts };
    delete newMocks[rosterId];
    set({ mockDrafts: newMocks });
    await supabase.from(TABLES.mockDrafts).delete().eq('roster_id', rosterId);
  },

  // Set / change the per-manager PIN that gates BOTH the mock draft board
  // and the draft queue page. If the manager has never created a board,
  // this inserts a fresh `mock_drafts` row with empty picks; otherwise it
  // updates the pin_hash in place. The same PIN protects both surfaces
  // because they share the gate — once unlocked on one, the other uses
  // the same hash to verify.
  setManagerPin: async (rosterId, pinHash) => {
    const existing = get().mockDrafts[rosterId];
    if (existing) {
      set(s => ({
        mockDrafts: { ...s.mockDrafts, [rosterId]: { ...existing, pinHash } },
      }));
      await supabase.from(TABLES.mockDrafts).update({
        pin_hash: pinHash, updated_at: new Date().toISOString(),
      }).eq('roster_id', rosterId);
    } else {
      set(s => ({
        mockDrafts: {
          ...s.mockDrafts,
          [rosterId]: { pinHash, picks: [], mockTrades: [] },
        },
      }));
      await supabase.from(TABLES.mockDrafts).upsert({
        roster_id: rosterId, pin_hash: pinHash, picks: [],
      });
    }
  },

  // ---------- NAMED SAVED MOCK DRAFTS ----------
  //
  // A "saved" mock draft is a snapshot of a manager's working board
  // (everything in `mock_drafts.picks`, including hypothetical mockTrade
  // entries) stored under a user-chosen name. Saves are independent of
  // the working board: editing the working board does NOT mutate any
  // save, and loading a save copies its picks back over the working
  // board (with confirm). Multiple saves per manager — the manager
  // picks the names ("Best-case", "If Bijan slides", etc.).

  // Persist a named copy of the given picks array. `picks` is the full
  // mock board JSONB (real picks + mockTrade entries). Returns the new
  // saved row so the caller can show it immediately.
  saveMockDraftAs: async (rosterId, name, picks) => {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    const { data, error } = await supabase
      .from(TABLES.savedMockDrafts)
      .insert({ roster_id: rosterId, name: trimmed, picks: picks || [] })
      .select()
      .single();
    if (error) {
      console.error('saveMockDraftAs failed:', error);
      return null;
    }
    const entry = {
      id: data.id,
      rosterId: data.roster_id,
      name: data.name,
      picks: data.picks || [],
      createdAt: data.created_at ? new Date(data.created_at).getTime() : Date.now(),
      updatedAt: data.updated_at ? new Date(data.updated_at).getTime() : Date.now(),
    };
    set(s => {
      const list = s.savedMockDrafts[rosterId] || [];
      return {
        savedMockDrafts: {
          ...s.savedMockDrafts,
          [rosterId]: [entry, ...list],
        },
      };
    });
    return entry;
  },

  // Overwrite an existing named save with the current working picks.
  // Useful for "Update this save" when iterating on the same scenario.
  overwriteSavedMockDraft: async (savedId, picks) => {
    const { data, error } = await supabase
      .from(TABLES.savedMockDrafts)
      .update({ picks: picks || [], updated_at: new Date().toISOString() })
      .eq('id', savedId)
      .select()
      .single();
    if (error) {
      console.error('overwriteSavedMockDraft failed:', error);
      return null;
    }
    set(s => {
      const next = { ...s.savedMockDrafts };
      Object.keys(next).forEach(rid => {
        next[rid] = (next[rid] || []).map(sv =>
          sv.id === savedId
            ? {
                ...sv,
                picks: data.picks || [],
                updatedAt: data.updated_at ? new Date(data.updated_at).getTime() : Date.now(),
              }
            : sv
        );
      });
      return { savedMockDrafts: next };
    });
    return data;
  },

  renameSavedMockDraft: async (savedId, newName) => {
    const trimmed = (newName || '').trim();
    if (!trimmed) return;
    set(s => {
      const next = { ...s.savedMockDrafts };
      Object.keys(next).forEach(rid => {
        next[rid] = (next[rid] || []).map(sv =>
          sv.id === savedId ? { ...sv, name: trimmed } : sv
        );
      });
      return { savedMockDrafts: next };
    });
    await supabase.from(TABLES.savedMockDrafts).update({
      name: trimmed, updated_at: new Date().toISOString(),
    }).eq('id', savedId);
  },

  deleteSavedMockDraft: async (savedId) => {
    set(s => {
      const next = { ...s.savedMockDrafts };
      Object.keys(next).forEach(rid => {
        next[rid] = (next[rid] || []).filter(sv => sv.id !== savedId);
      });
      return { savedMockDrafts: next };
    });
    await supabase.from(TABLES.savedMockDrafts).delete().eq('id', savedId);
  },

  // Copy a saved snapshot's picks back onto the working board. The
  // working board's PIN stays in place — only the `picks` payload is
  // replaced. Caller is responsible for confirming with the user since
  // this clobbers whatever's currently on the board.
  loadSavedMockDraft: async (rosterId, savedId) => {
    const list = get().savedMockDrafts[rosterId] || [];
    const sv = list.find(s => s.id === savedId);
    if (!sv) return;
    await get().updateMockDraftPicks(rosterId, sv.picks || []);
  },

  getTeam: (rosterId) => get().teams.find(t => t.rosterId === rosterId),
  getAssets: (rosterId) => get().teamAssets[rosterId] || { players: [], picks: [] },

  // ---------- DRAFT QUEUE ----------
  //
  // The queue is a manager's private ordered wishlist of players. If the
  // clock runs out (or the commissioner triggers auto-pick) we walk this
  // list in order and grab the first player who is still actually
  // available — not yet drafted, not already somebody's keeper. The raw
  // list is preserved across picks/keepers so the manager can reorder it
  // once up-front and not have to re-rank between picks; filtering is
  // done at pick time, not at storage time.

  // Replace the full queue for a roster (used for drag-and-reorder UI).
  setDraftQueue: async (rosterId, playerIds) => {
    const ids = Array.from(new Set((playerIds || []).filter(Boolean)));
    set(s => ({ draftQueues: { ...s.draftQueues, [rosterId]: ids } }));
    await supabase.from(TABLES.draftQueues).upsert({
      roster_id: rosterId,
      player_ids: ids,
      updated_at: new Date().toISOString(),
    });
  },

  // Append a player to the end of a roster's queue (no-op if already in).
  addToQueue: async (rosterId, playerId) => {
    const current = get().draftQueues[rosterId] || [];
    if (current.includes(playerId)) return;
    const next = [...current, playerId];
    await get().setDraftQueue(rosterId, next);
  },

  // Remove a player from a roster's queue.
  removeFromQueue: async (rosterId, playerId) => {
    const current = get().draftQueues[rosterId] || [];
    if (!current.includes(playerId)) return;
    const next = current.filter(id => id !== playerId);
    await get().setDraftQueue(rosterId, next);
  },

  // Swap two entries in the queue — used by the up/down buttons.
  moveInQueue: async (rosterId, fromIndex, toIndex) => {
    const current = get().draftQueues[rosterId] || [];
    if (
      fromIndex < 0 || toIndex < 0 ||
      fromIndex >= current.length || toIndex >= current.length ||
      fromIndex === toIndex
    ) return;
    const next = current.slice();
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    await get().setDraftQueue(rosterId, next);
  },

  // ---------- DRAFT ----------

  // Save the live draft. Uses a compare-and-set in the database so two
  // screens saving at once can't erase each other's work. Returns
  // { success } or { conflict: true } when someone else saved first (the
  // latest state has already been loaded when that happens).
  // Pass a function when the patch depends on the current state: a retry then
  // works from the latest version. Returning null from it cancels the save.
  _persistDraftState: async (patchOrFn, { retry = true } = {}) => {
    const base = get().draftState;
    const patch = typeof patchOrFn === 'function' ? patchOrFn(base) : patchOrFn;
    if (!patch) return { success: false, cancelled: true };
    const next = { ...base, ...patch };
    // Show it right away; the database result below confirms or corrects it.
    set({ draftState: next });
    get().rebuildAssets();
    const row = draftStateToRow(next);

    if (casAvailable !== false) {
      const { data, error } = await supabase.rpc('draft_state_cas_2027', {
        expected_version: base.version || 0,
        next: row,
      });
      if (!error) {
        casAvailable = true;
        const saved = Array.isArray(data) ? data[0] : data;
        if (saved) {
          get()._applyDraftRow(saved);
          syncChannel?.send({ type: 'broadcast', event: 'draft_state', payload: saved });
          return { success: true };
        }
        // Someone else saved first. Load theirs; re-apply simple patches once.
        set({ draftState: base });
        await get().refreshDraftState();
        if (retry && !('picks' in patch)) return get()._persistDraftState(patchOrFn, { retry: false });
        return { success: false, conflict: true };
      }
      // Migration not run yet: fall back to the old plain save.
      if (error.code === 'PGRST202' || /draft_state_cas_2027|function/i.test(error.message || '')) {
        casAvailable = false;
      } else {
        console.error('draft_state save failed:', error);
        await get().refreshDraftState();
        return { success: false, error };
      }
    }

    const { error } = await supabase.from(TABLES.draftState).upsert({ ...row, updated_at: new Date().toISOString() });
    if (error) console.error('draft_state upsert failed:', error);
    else syncChannel?.send({ type: 'broadcast', event: 'draft_state', payload: { ...row, version: next.version || 0 } });
    return { success: !error, error };
  },

  // Commissioner toggles. `isActive` arms the draft and exposes the manager
  // pick tab. `isTrial` marks every pick as non-committal so the simulation
  // can be wiped before the real draft.
  setDraftMode: async (isActive, isTrial) => {
    if (!isTrial) {
      const ended = await get()._endTrialTrades();
      if (!ended.success) return ended;
    }
    return get()._persistDraftState(current => {
      const patch = { isActive: !!isActive, isTrial: !!isTrial };
      if (isActive && !current.startedAt) {
        patch.startedAt = Date.now();
        patch.currentPickStartTime = Date.now();
        patch.endedAt = null;
      }
      // Resuming after a pause: start a fresh clock for the team on the clock
      // (pausing clears it, and without this the clock would sit frozen).
      if (isActive && !patch.currentPickStartTime && !current.currentPickStartTime) {
        patch.currentPickStartTime = Date.now();
      }
      if (!isActive) {
        patch.currentPickStartTime = null;
        Object.assign(patch, endPause(current.timeouts));
      }
      return patch;
    });
  },

  // Undo everything trade-related a trial draft did: its trades and the offers
  // made during it. Offers that were open before it started are open again.
  _endTrialTrades: async () => {
    const { draftState } = get();
    if (!isTrialDraft(draftState)) return { success: true };
    const start = new Date(draftState.startedAt).toISOString();
    const updated_at = new Date().toISOString();
    const results = await Promise.all([
      supabase.from(TABLES.trades).update({ status: 'pending', updated_at }).eq('status', 'trial').lt('created_at', start),
      supabase.from(TABLES.trades).update({ status: 'cancelled', updated_at }).in('status', ['trial', 'pending']).gte('created_at', start),
    ]);
    get().scheduleHydrate(0);
    return results.some(r => r.error)
      ? { success: false, errors: ['Couldn’t undo the trial trades. Check your connection and try again.'] }
      : { success: true };
  },

  // Stop the pick clock so a trade can be worked out. Managers spend their
  // own; the commissioner can spend one for any team.
  callTradeTimeout: async ({ rosterId }) => {
    const { currentUser } = get();
    const isCommish = !!currentUser?.isCommissioner;
    const calledDuring = get().getCurrentPickSlot()?.pickIndex;
    let refused = null;
    const saved = await get()._persistDraftState(draft => {
      const now = Date.now();
      const left = timeoutsLeft(draft, rosterId);
      const slot = get().getCurrentPickSlot();
      if (!draft.timeouts || !draft.isActive || !draft.currentPickStartTime || !slot) refused = 'The pick clock isn’t running.';
      else if (!isCommish && currentUser?.rosterId !== rosterId) refused = 'You can only use your own timeouts.';
      else if (slot.pickIndex !== calledDuring) refused = 'That pick was just made.';
      else if (pauseMsLeft(draft, now) > 0) refused = 'A timeout is already running.';
      else if (left <= 0) refused = 'No timeouts left.';
      else if (!isCommish && slot.currentRosterId !== rosterId && !hasPendingOffer(get().trades, rosterId)) refused = 'You need to be on the clock or have a trade offer pending.';
      if (refused) return null;
      return {
        // Carry over what an earlier timeout already saved on this pick.
        currentPickStartTime: draft.currentPickStartTime + pausedMs(draft, now),
        timeouts: {
          left: { ...draft.timeouts.left, [rosterId]: left - 1 },
          pause: { byRoster: rosterId, startedAt: now, durationSec: TRADE_TIMEOUT_SECONDS },
        },
      };
    });
    return refused ? { success: false, errors: [refused] } : saved;
  },

  // End a timeout early; the clock carries on from where it stopped. The
  // timeout still counts as used.
  endTradeTimeout: async () => {
    const { currentUser } = get();
    let refused = null;
    const saved = await get()._persistDraftState(draft => {
      const pause = draft.timeouts?.pause;
      if (!pause) return null;
      if (!currentUser?.isCommissioner && pause.byRoster !== currentUser?.rosterId) {
        refused = 'Only the team that called it can end it.';
        return null;
      }
      return {
        ...endPause(draft.timeouts),
        currentPickStartTime: draft.currentPickStartTime ? draft.currentPickStartTime + pausedMs(draft, Date.now()) : null,
      };
    });
    if (refused) return { success: false, errors: [refused] };
    return saved.cancelled ? { success: true } : saved;
  },

  // Kick the clock fresh for the current pick (used on undo / resume).
  resetPickClock: async () => {
    await get()._persistDraftState({ currentPickStartTime: Date.now() });
  },

  // Who is on the clock right now. With the roster-size cap, slots whose
  // owner is already at ROSTER_SIZE_LIMIT (keepers + drafted) are skipped,
  // so we have to project the order rather than just index by picks.length.
  getCurrentPickSlot: () => {
    const { draftOrder, draftState, keepers, teams, bonusPlayers } = get();
    const projection = projectDraftOrder(
      draftOrder, draftState.picks || [], keepers, teams, bonusPlayers
    );
    return projection.find(s => s.status === 'pending') || null;
  },

  makeDraftPick: async ({ rosterId, playerId, wasAuto = false, expectedPickIndex = null, _retried = false }) => {
    const { draftOrder, draftState, playerDB, keepers, teams, bonusPlayers } = get();
    // Resolve the on-the-clock slot through the projection so any team that
    // hit the 17-roster cap before this slot gets auto-skipped, exactly as
    // the UI shows.
    const projection = projectDraftOrder(
      draftOrder, draftState.picks || [], keepers, teams, bonusPlayers
    );
    const next = projection.find(s => s.status === 'pending');
    if (!next) return { success: false, errors: ['Draft is over'] };
    // Pinned to a specific pick: if that pick has already been made (by
    // another screen), don't roll this choice over onto the next pick.
    if (expectedPickIndex != null && next.pickIndex !== expectedPickIndex) {
      return { success: false, errors: ['That pick was already made on another screen.'] };
    }
    if (next.currentRosterId !== rosterId) {
      return { success: false, errors: ['It is not your turn to pick'] };
    }
    const alreadyPicked = new Set((draftState.picks || []).map(p => p.playerId));
    if (alreadyPicked.has(playerId)) {
      return { success: false, errors: ['Player already drafted'] };
    }
    const p = playerDB[playerId];
    if (!p) return { success: false, errors: ['Unknown player'] };

    const pickEntry = {
      // pickIndex now points at the slot's position in draftOrder — not
      // picks.length — so it stays a stable cross-reference even when the
      // draft order has skipped slots between real picks.
      pickIndex: next.pickIndex,
      round: next.round,
      slot: next.slot,
      rosterId,
      playerId,
      playerName: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
      position: p.position,
      nflTeam: p.team || null,
      timestamp: Date.now(),
      wasAuto: !!wasAuto,
    };
    const nextPicks = [...(draftState.picks || []), pickEntry];
    // Re-project with the new pick applied; if no 'pending' slots remain
    // (every other team is also at the cap or has all picks made) the
    // draft is complete.
    const nextProjection = projectDraftOrder(
      draftOrder, nextPicks, keepers, teams, bonusPlayers
    );
    const isDone = !nextProjection.some(s => s.status === 'pending');
    const saved = await get()._persistDraftState({
      picks: nextPicks,
      currentPickStartTime: isDone ? null : Date.now(),
      endedAt: isDone ? Date.now() : null,
      isActive: isDone ? false : true,
      ...endPause(get().draftState.timeouts),
    });
    if (saved?.conflict) {
      // Another screen saved a moment before us and the latest draft is now
      // loaded. Try once more: this re-checks whose turn it is and whether
      // the player is still available, so nothing is ever double-picked.
      if (!_retried) return get().makeDraftPick({ rosterId, playerId, wasAuto, expectedPickIndex: expectedPickIndex ?? next.pickIndex, _retried: true });
      return { success: false, errors: ['The draft just changed on another screen. Check the board and try again.'] };
    }
    if (saved && saved.success === false) {
      return { success: false, errors: ['Couldn’t save the pick. Check your connection and try again.'] };
    }
    return { success: true, pick: pickEntry, isDone };
  },

  // Auto-pick for the team currently on the clock. First tries the
  // manager's own draft queue, walking it in order and picking the first
  // player who is still available. If the queue is empty or every queued
  // player is already gone, falls back to Best Player Available by
  // Sleeper's search_rank ADP. Either way the pick is tagged wasAuto so
  // the draft log shows it wasn't a manual selection.
  // `expectedPickIndex` (optional) makes the call a no-op if that pick was
  // already made — used by the clock-expiry auto-pick so a late timer can
  // never pick for the next team.
  autoPickBPA: async (opts) => {
    const expectedPickIndex = opts && typeof opts.expectedPickIndex === 'number' ? opts.expectedPickIndex : null;
    const { draftOrder, draftState, playerDB, keepers, teams, bonusPlayers, draftQueues } = get();
    // Use the projection so we auto-pick for the actual on-the-clock team,
    // not whoever happens to sit at picks.length in a draft order that has
    // skipped slots from full rosters.
    const projection = projectDraftOrder(
      draftOrder, draftState.picks || [], keepers, teams, bonusPlayers
    );
    const slot = projection.find(s => s.status === 'pending');
    if (!slot) return { success: false, errors: ['Draft is over'] };
    if (expectedPickIndex != null && slot.pickIndex !== expectedPickIndex) {
      return { success: false, errors: ['That pick was already made'] };
    }
    const takenIds = new Set([
      ...(draftState.picks || []).map(p => p.playerId),
      ...Object.values(keepers).flat(),
    ]);

    // 1) Try the on-the-clock manager's queue in order.
    const queue = draftQueues?.[slot.currentRosterId] || [];
    for (const pid of queue) {
      if (takenIds.has(pid)) continue;
      const p = playerDB?.[pid];
      if (!p || !p.position || p.status === 'Retired') continue;
      return get().makeDraftPick({
        expectedPickIndex: slot.pickIndex,
        rosterId: slot.currentRosterId,
        playerId: pid,
        wasAuto: true,
      });
    }

    // 2) Fall back to the best-ranked undrafted player who is on an NFL team.
    const candidates = Object.entries(playerDB || {})
      .filter(([id, p]) => p && p.position && p.team && p.status !== 'Retired' && !takenIds.has(id) && draftRank(p))
      .sort((a, b) => a[1].search_rank - b[1].search_rank);
    const best = candidates[0];
    if (!best) return { success: false, errors: ['No available players found'] };
    return get().makeDraftPick({
        expectedPickIndex: slot.pickIndex,
      rosterId: slot.currentRosterId,
      playerId: best[0],
      wasAuto: true,
    });
  },

  undoLastDraftPick: async () => {
    const { draftState } = get();
    const picks = draftState.picks || [];
    if (picks.length === 0) return;
    const nextPicks = picks.slice(0, -1);
    await get()._persistDraftState({
      picks: nextPicks,
      currentPickStartTime: Date.now(),
      endedAt: null,
      isActive: true,
      ...endPause(draftState.timeouts),
    });
  },

  // Wipe the entire draft log. Commissioner-only; intended for trial mode
  // resets, but also the "start over" button on the real draft.
  resetDraft: async () => {
    const ended = await get()._endTrialTrades();
    if (!ended.success) return ended;
    return get()._persistDraftState({
      ...EMPTY_DRAFT_STATE,
      timeouts: get().draftState.timeouts ? EMPTY_TIMEOUTS : null,
    });
  },

  // End draft — marks complete, stops the clock. Does NOT wipe picks (the
  // log is the record). For trial mode, pair this with resetDraft.
  endDraft: async () => {
    await get()._persistDraftState({
      isActive: false,
      endedAt: Date.now(),
      currentPickStartTime: null,
    });
  },

  // ---------- DRAFT LOTTERY ----------
  //
  // The four teams in draft slots 1-4 (worst four finishers) are drawn for
  // picks 1-4. Every write goes to the single lottery row so the wheel spins
  // in sync on every screen watching the stream.

  _persistLottery: async (patch) => {
    const next = { ...get().lottery, ...patch };
    set({ lottery: next });
    const { error } = await supabase.from(TABLES.lottery).upsert({
      id: 1,
      odds: next.odds,
      participants: next.participants,
      results: next.results,
      spin: next.spin,
      applied: next.applied,
      updated_at: new Date().toISOString(),
    });
    if (error) console.error('lottery upsert failed:', error);
    else syncChannel?.send({ type: 'broadcast', event: 'lottery', payload: {} });
    return { success: !error, error };
  },

  setLotteryOdds: async (odds) => {
    const clean = odds.map(n => Math.max(0, Math.round(Number(n) || 0)));
    return get()._persistLottery({ odds: clean });
  },

  // Snapshot the teams currently in slots 1..4 as the lottery field.
  startLottery: async () => {
    const { draftPositions, lottery } = get();
    const bySlot = {};
    Object.entries(draftPositions).forEach(([rid, pos]) => { bySlot[pos] = Number(rid); });
    const participants = [];
    for (let slot = 1; slot <= LOTTERY_SIZE; slot++) {
      if (!bySlot[slot]) return { success: false, error: `Draft slot ${slot} has no team yet. Set slots 1-${LOTTERY_SIZE} first.` };
      participants.push(bySlot[slot]);
    }
    const total = lottery.odds.reduce((a, b) => a + b, 0);
    if (total <= 0) return { success: false, error: 'Give at least one team a chance above 0%.' };
    return get()._persistLottery({ participants, results: [], spin: null, applied: false });
  },

  // Draw the next pick. The winner is decided here (once, by the
  // commissioner's screen) and broadcast with the exact wheel rotation.
  spinLottery: async () => {
    const { lottery } = get();
    const { participants, results, odds } = lottery;
    if (participants.length !== LOTTERY_SIZE) return { success: false, error: 'Start the lottery first.' };
    if (results.length >= LOTTERY_SIZE) return { success: false, error: 'Every pick has been drawn.' };
    if (lottery.spin && Date.now() - lottery.spin.at < LOTTERY_SPIN_MS) return { success: false, error: 'The wheel is still spinning.' };

    const remaining = participants.filter(rid => !results.includes(rid));
    const segments = remaining.map(rid => ({ rosterId: rid, weight: Math.max(0, odds[participants.indexOf(rid)]) }));
    let total = segments.reduce((a, s) => a + s.weight, 0);
    if (total <= 0) { segments.forEach(s => { s.weight = 1; }); total = segments.length; }

    // Weighted draw
    let r = secureRandom() * total;
    let winnerIdx = segments.length - 1;
    for (let i = 0; i < segments.length; i++) {
      if (r < segments[i].weight) { winnerIdx = i; break; }
      r -= segments[i].weight;
    }
    const winner = segments[winnerIdx].rosterId;

    // Land the pointer (12 o'clock) somewhere inside the winner's wedge,
    // away from the edges, after several full turns.
    let start = 0;
    for (let i = 0; i < winnerIdx; i++) start += (segments[i].weight / total) * 360;
    const span = (segments[winnerIdx].weight / total) * 360;
    const landAt = start + span * (0.2 + secureRandom() * 0.6);
    const rotation = 360 * 7 + (360 - landAt);

    const nextResults = [...results, winner];
    // Last team standing takes the final lottery pick automatically.
    const left = participants.filter(rid => !nextResults.includes(rid));
    if (left.length === 1) nextResults.push(left[0]);

    return get()._persistLottery({
      results: nextResults,
      spin: { pick: results.length + 1, winner, rotation, segments, at: Date.now() },
    });
  },

  // Write the drawn order into draft slots 1..4.
  applyLottery: async () => {
    const { lottery, draftPositions } = get();
    if (lottery.results.length !== LOTTERY_SIZE) return { success: false, error: 'Finish the draw first.' };
    const next = { ...draftPositions };
    const results = lottery.results;
    // Slots the lottery teams are leaving (normally 1-4 already).
    const freed = results.map(rid => next[rid]).filter(Boolean);
    results.forEach((rid, i) => { next[rid] = i + 1; });
    // If someone else was moved into slots 1-4 after the lottery started,
    // hand them the slots the lottery teams vacated so no slot is shared.
    const leftover = freed.filter(slot => slot > LOTTERY_SIZE);
    Object.keys(next).forEach(key => {
      const rid = Number(key);
      if (!results.includes(rid) && next[rid] <= LOTTERY_SIZE) next[rid] = leftover.shift() ?? null;
    });
    Object.keys(next).forEach(key => { if (next[key] == null) delete next[key]; });
    await get().setAllDraftPositions(next);
    return get()._persistLottery({ applied: true });
  },

  resetLottery: async () => get()._persistLottery({ participants: [], results: [], spin: null, applied: false }),

  // Fill draft slots from Sleeper's final standings: worst record picks 1st.
  // `teams` is already sorted best → worst (wins, then points).
  setDraftPositionsFromStandings: async () => {
    const { teams } = get();
    const next = {};
    teams.forEach((t, idx) => { next[t.rosterId] = teams.length - idx; });
    await get().setAllDraftPositions(next);
  },

  resetAll: async () => {
    await Promise.all([
      supabase.from(TABLES.rankings).delete().gte('roster_id', 0),
      supabase.from(TABLES.keepers).delete().gte('roster_id', 0),
      supabase.from(TABLES.slotsBurned).delete().gte('roster_id', 0),
      supabase.from(TABLES.trades).delete().neq('id', ''),
      supabase.from(TABLES.mockDrafts).delete().gte('roster_id', 0),
      supabase.from(TABLES.savedMockDrafts).delete().gte('roster_id', 0),
      supabase.from(TABLES.draftQueues).delete().gte('roster_id', 0),
    ]);
    set({
      draftPositions: {}, savedKeepers: {}, savedSlotsBurned: {}, keepers: {}, slotsBurned: {}, trades: [], mockDrafts: {},
      savedMockDrafts: {},
      draftQueues: {},
      currentUser: null,
    });
    saveUser(null);
    get().rebuildAssets();
  },
}));

export default useStore;

// Handy for poking at state from the browser console while developing.
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') window.__store = useStore;
