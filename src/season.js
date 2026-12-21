// Season config — the one place to change when the league rolls over.
//
// Sleeper issues a new league ID every season when the league renews. The
// offseason that leads into the SEASON draft runs off the league that just
// finished: the 2027 offseason uses the 2026-season league (renewed from the
// 2025 league 1250556742954135552), which also carries the 2027/2028 traded
// picks. To roll over next year: set SEASON to the new draft year and paste
// the just-finished league's ID (Sleeper → league settings, or the URL).
// REACT_APP_SLEEPER_LEAGUE_ID overrides the ID without a code change.
export const SEASON = 2027;
export const LEAGUE_NAME = 'Show Me The Money';
export const LEAGUE_ID = process.env.REACT_APP_SLEEPER_LEAGUE_ID || '1389677483426578432';

// Supabase tables are scoped per draft year (keepers_2027, trades_2027, …) so
// a new offseason starts clean while last year's keepers, trades and draft
// log stay in their own tables as history. Create them with
// supabase_offseason_2027.sql before the first login of the season.
export const TABLE_SUFFIX = `_${SEASON}`;
