const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// Sleeper's ranking, or null for unranked players. Sleeper never clears the
// rank of someone who left the league (Todd Gurley still sits in the top 30),
// so a veteran with no team and no news for a year counts as unranked.
export function draftRank(p) {
  const rank = p?.search_rank;
  if (!rank || rank >= 9999) return null;
  if (!p.team && p.years_exp > 0 && Date.now() - (p.news_updated || 0) > YEAR_MS) return null;
  return rank;
}
