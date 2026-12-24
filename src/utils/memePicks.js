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
// Bumped to v2 to invalidate any earlier cache from before the trial-mode
// guard came off — stale v1 caches were hiding memes for existing users.
const CACHE_KEY = 'memePicks_v2';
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
    title: '🥔 LEAGUE HOT POTATO',
    message: `Owned by ${s.uniqueOwners.size} different managers this year — nobody wants him, nobody can quit him.`,
    stat: `${s.uniqueOwners.size} owners · ${s.adds} adds`,
  }));
  benched.forEach(([pid, s]) => claim(pid, {
    tier: 'bench',
    title: '🪑 THE BENCH ARTIST',
    message: `Dropped ${Math.round(s.benchPts)} points while riding somebody's bench this year. Pure heartbreak fuel.`,
    stat: `${Math.round(s.benchPts)} bench pts`,
  }));
  zeros.forEach(([pid, s]) => claim(pid, {
    tier: 'zero',
    title: '💀 ZERO HERO',
    message: `Started ${s.zeroStarts} times for ≤3 pts. A true trust fall.`,
    stat: `${s.zeroStarts} donuts started`,
  }));
  dropped.forEach(([pid, s]) => claim(pid, {
    tier: 'dropped',
    title: "🗑️ DROPPED LIKE HE'S HOT",
    message: `Cut ${s.drops} times this year. He keeps coming back, you keep letting him go.`,
    stat: `${s.drops} total drops`,
  }));
  added.forEach(([pid, s]) => claim(pid, {
    tier: 'pinball',
    title: '🎰 WAIVER WIRE PINBALL',
    message: `Claimed ${s.adds} times off the wire. Chronic streamer bait.`,
    stat: `${s.adds} total adds`,
  }));

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      leagueId, fetchedAt: Date.now(), picks,
    }));
  } catch (e) { /* quota or storage disabled — fetch succeeded, just no cache */ }

  return picks;
}

// Tier → className tokens the big-flash renderer uses to swap its palette.
// Tier-specific Tailwind defaults (amber/red/sky/zinc/fuchsia) for the
// distinguishing colors; ink-* and other design tokens for backgrounds so
// the overlay still sits in the "broadcast night" visual language.
export const MEME_TIER_STYLES = {
  potato: {
    border: 'border-amber-400/70',
    accent: 'text-amber-300',
    glow: 'shadow-amber-500/40',
    chip: 'bg-amber-400/15 text-amber-200 border border-amber-400/40',
    gradient: 'from-ink-900 via-amber-950/50 to-ink-900',
  },
  bench: {
    border: 'border-sky/80',
    accent: 'text-sky-light',
    glow: 'shadow-sky/40',
    chip: 'bg-sky/15 text-sky-light border border-sky/40',
    gradient: 'from-ink-900 via-sky-950/50 to-ink-900',
  },
  zero: {
    border: 'border-zinc-400/70',
    accent: 'text-zinc-300',
    glow: 'shadow-zinc-500/40',
    chip: 'bg-zinc-400/15 text-zinc-200 border border-zinc-400/40',
    gradient: 'from-ink-900 via-ink-700 to-ink-900',
  },
  dropped: {
    border: 'border-signal/80',
    accent: 'text-signal-light',
    glow: 'shadow-signal/40',
    chip: 'bg-signal/15 text-signal-light border border-signal/40',
    gradient: 'from-ink-900 via-red-950/50 to-ink-900',
  },
  pinball: {
    border: 'border-fuchsia-400/70',
    accent: 'text-fuchsia-300',
    glow: 'shadow-fuchsia-500/40',
    chip: 'bg-fuchsia-400/15 text-fuchsia-200 border border-fuchsia-400/40',
    gradient: 'from-ink-900 via-fuchsia-950/50 to-ink-900',
  },
};
