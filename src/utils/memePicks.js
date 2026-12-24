// Draft meme-tier special picks, computed from the LEAGUE's own
// Sleeper transaction + matchup history. The idea: during the draft
// (real or trial), when a manager picks one of a handful of standout
// meme players — the guy everybody kept picking up and dropping, the
// one who torched his owner's bench all year, the one somebody started
// for a donut six times — the big-flash overlay swaps in a custom
// message making fun of that player's year in the league.
//
// Meme-only, by design: these players almost never get kept, so they're
// statistically the most likely to actually get drafted and trigger the
// animation.
//
// Fetches transactions and matchups per Sleeper week (1-18 covers regular
// season + playoffs; empty weeks return []). Stats per player:
//   - adds / drops: transaction counts
//   - uniqueOwners: distinct roster_ids that ever added them
//   - benchPts: cumulative points scored while NOT in starters
//   - zeroStarts: times started with <=3 pts (donut territory)
//
// Cached in localStorage with a 12h TTL so we don't hammer Sleeper on
// every page load — adds/drops shift daily during the season, and a
// half-day cache catches changes without over-fetching.
const BASE = 'https://api.sleeper.app/v1';
// Bump when the shape of a cached entry changes.
const CACHE_KEY = 'memePicks_v3';
const TTL_MS = 12 * 60 * 60 * 1000;
const WEEKS = Array.from({ length: 18 }, (_, i) => i + 1);

async function sget(path) {
  const r = await fetch(`${BASE}${path}`);
  if (!r.ok) throw new Error(`Sleeper ${r.status} on ${path}`);
  return r.json();
}

export async function fetchMemePicks(leagueId, { force = false } = {}) {
  if (!leagueId) return {};
  if (!force) {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        const stillFresh =
          parsed?.leagueId === leagueId &&
          parsed.fetchedAt &&
          Date.now() - parsed.fetchedAt < TTL_MS;
        if (stillFresh && parsed.picks) return parsed.picks;
      }
    } catch (e) { /* fall through */ }
  }

  const [txLists, mtLists] = await Promise.all([
    Promise.all(WEEKS.map(w => sget(`/league/${leagueId}/transactions/${w}`).catch(() => []))),
    Promise.all(WEEKS.map(w => sget(`/league/${leagueId}/matchups/${w}`).catch(() => []))),
  ]);

  const stats = {};
  const bump = (pid) => {
    if (!stats[pid]) stats[pid] = { adds: 0, drops: 0, uniqueOwners: new Set(), benchPts: 0, zeroStarts: 0 };
    return stats[pid];
  };

  // Transactions: only count completed; failed waivers don't earn a meme.
  txLists.flat().forEach(tx => {
    if (!tx || tx.status !== 'complete') return;
    if (tx.adds) {
      Object.entries(tx.adds).forEach(([pid, rid]) => {
        const s = bump(pid);
        s.adds++;
        if (rid != null) s.uniqueOwners.add(rid);
      });
    }
    if (tx.drops) {
      Object.keys(tx.drops).forEach(pid => { bump(pid).drops++; });
    }
  });

  // Bench points only count when the player scored real points (>=10) so
  // a backup who went 0-for-0 doesn't skew "bench artist". Donut starts
  // need <=3 — low enough that it meaningfully cost the week.
  mtLists.flat().forEach(mt => {
    if (!mt) return;
    const starters = new Set(mt.starters || []);
    Object.entries(mt.players_points || {}).forEach(([pid, pt]) => {
      if (!pid || pid === '0') return;
      const score = Number(pt) || 0;
      if (starters.has(pid)) {
        if (score <= 3) bump(pid).zeroStarts++;
      } else if (score >= 10) {
        bump(pid).benchPts += score;
      }
    });
  });

  const entries = Object.entries(stats);
  const topBy = (getKey, k, min = 1) => entries
    .filter(([, s]) => getKey(s) >= min)
    .sort(([, a], [, b]) => getKey(b) - getKey(a))
    .slice(0, k);

  // Hot Potato needs at least 3 distinct owners — two owners is just
  // normal waiver churn, not a meme.
  const hotPotato = entries
    .filter(([, s]) => s.uniqueOwners.size >= 3)
    .sort(([, a], [, b]) => b.uniqueOwners.size - a.uniqueOwners.size)
    .slice(0, 3);

  const dropped = topBy(s => s.drops, 3, 2);
  const added = topBy(s => s.adds, 3, 2);
  const benched = topBy(s => s.benchPts, 3, 20);
  const zeros = topBy(s => s.zeroStarts, 3, 2);

  // Dedupe: first category to claim a player wins. Priority order below
  // picks the most memorable take when a player qualifies for multiple.
  const picks = {};
  const claim = (pid, entry) => { if (!picks[pid]) picks[pid] = entry; };

  hotPotato.forEach(([pid, s]) => claim(pid, {
    tier: 'potato',
    title: 'League hot potato',
    message: `Owned by ${s.uniqueOwners.size} different managers this year — nobody wants him, nobody can quit him.`,
  }));
  benched.forEach(([pid, s]) => claim(pid, {
    tier: 'bench',
    title: 'The bench artist',
    message: `Dropped ${Math.round(s.benchPts)} points while riding somebody's bench this year. Pure heartbreak fuel.`,
  }));
  zeros.forEach(([pid, s]) => claim(pid, {
    tier: 'zero',
    title: 'Zero hero',
    message: `Started ${s.zeroStarts} times for ≤3 pts. A true trust fall.`,
  }));
  dropped.forEach(([pid, s]) => claim(pid, {
    tier: 'dropped',
    title: "Dropped like he's hot",
    message: `Cut ${s.drops} times this year. He keeps coming back, you keep letting him go.`,
  }));
  added.forEach(([pid, s]) => claim(pid, {
    tier: 'pinball',
    title: 'Waiver wire pinball',
    message: `Claimed ${s.adds} times off the wire. Chronic streamer bait.`,
  }));

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      leagueId, fetchedAt: Date.now(), picks,
    }));
  } catch (e) { /* quota or storage disabled — fetch succeeded, just no cache */ }

  return picks;
}

// How each tier looks on the pick card. Full class names so Tailwind keeps them.
export const MEME_TIERS = {
  potato: { emoji: '🥔', bg: 'bg-amber-400' },
  bench: { emoji: '🪑', bg: 'bg-sky-light' },
  zero: { emoji: '💀', bg: 'bg-zinc-300' },
  dropped: { emoji: '🗑️', bg: 'bg-signal' },
  pinball: { emoji: '🎰', bg: 'bg-fuchsia-400' },
};
