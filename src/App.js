import React, { useEffect, useState } from 'react';
import useStore, { LEAGUE_ID, LEAGUE_NAME } from './store';
import { fetchAllLeagueData, fetchPlayerDB, fetchTradedPicks } from './utils/sleeper';
import LoginPage from './pages/LoginPage';
import Layout from './components/Layout';

function LoadingScreen({ message }) {
  return (
    <div className="min-h-screen flex flex-col items-start justify-center gap-4 p-8 max-w-md mx-auto">
      <h1 className="font-display display-slant font-black text-chalk leading-[0.88] tracking-tight text-[3.4rem]">{LEAGUE_NAME}</h1>
      <div className="flex items-center gap-2 text-muted text-sm" role="status">
        <div className="w-4 h-4 border-2 border-cash border-t-transparent rounded-full animate-spin" />
        {message}
      </div>
    </div>
  );
}

function ErrorScreen({ error, onRetry }) {
  return (
    <div className="min-h-screen flex flex-col items-start justify-center gap-4 p-8 max-w-md mx-auto">
      <h1 className="font-display font-extrabold text-4xl text-[#f3f0e4]">Couldn’t reach Sleeper</h1>
      <p className="text-muted text-sm">
        The league data didn’t load. Check your connection, then try again. If it keeps failing, Sleeper may be down.
      </p>
      <div className="text-muted text-xs bg-ink-800 border border-line rounded-lg px-3 py-2 w-full break-words">{error}</div>
      <button onClick={onRetry} className="px-6 py-2.5 bg-cash text-ink-900 font-bold rounded-lg hover:bg-cash-light transition-colors">
        Try again
      </button>
    </div>
  );
}

export default function App() {
  const { currentUser, setLeagueData, leagueLoaded, hydrateFromSupabase, subscribeToSupabase, loadMemePicks } = useStore();
  const [loadState, setLoadState] = useState('loading');
  const [loadMsg, setLoadMsg] = useState('Connecting to Sleeper...');
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoadState('loading');
    setError('');
    try {
      setLoadMsg('Connecting to Sleeper...');
      const [{ teams }, tradedPicks] = await Promise.all([
        fetchAllLeagueData(LEAGUE_ID),
        fetchTradedPicks(LEAGUE_ID).catch(() => []),
      ]);
      setLoadMsg('Loading player database (may take a moment)...');
      const playerDB = await fetchPlayerDB();
      setLeagueData(teams, playerDB, tradedPicks);

      setLoadMsg('Syncing league state...');
      await hydrateFromSupabase();

      // Fire-and-forget: compute live-draft meme overlays from the league's
      // own Sleeper transaction/matchup history. Non-blocking so a slow
      // fetch doesn't delay the app load; the draft falls back to the
      // plain flash if these haven't landed yet.
      loadMemePicks();

      setLoadState('done');
    } catch (e) {
      setError(e.message || 'Unknown error');
      setLoadState('error');
    }
  };

  useEffect(() => {
    if (leagueLoaded) { setLoadState('done'); return; }
    loadData();
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (loadState !== 'done') return;
    const unsub = subscribeToSupabase();
    return unsub;
    // eslint-disable-next-line
  }, [loadState]);

  if (loadState === 'loading') return <LoadingScreen message={loadMsg} />;
  if (loadState === 'error') return <ErrorScreen error={error} onRetry={loadData} />;
  if (!currentUser) return <LoginPage />;
  return <Layout />;
}
