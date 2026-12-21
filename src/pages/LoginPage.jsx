import React, { useState } from 'react';
import useStore, { COMMISSIONER_PASSWORD, LEAGUE_NAME, SEASON } from '../store';
import { TeamAvatar, Button, Sheet } from '../components/ui';

export default function LoginPage() {
  const { teams, setCurrentUser } = useStore();
  const [commishOpen, setCommishOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleCommish = () => {
    if (password === COMMISSIONER_PASSWORD) setCurrentUser('commissioner', true);
    else setError('That password doesn’t match.');
  };

  return (
    <div className="min-h-screen px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="mx-auto w-full max-w-lg">
        <header className="mb-8">
          <h1 className="font-display text-[4.5rem] font-black leading-[0.8] text-gold sm:text-[5.5rem]">{LEAGUE_NAME}</h1>
          <p className="mt-4 max-w-xs text-base text-muted">
            The <span className="font-semibold text-chalk">{SEASON}</span> offseason. Keepers, trades, the lottery and the draft.
          </p>
        </header>

        <h2 className="mb-3 font-display text-2xl font-bold text-chalk">Who are you?</h2>
        {teams.length === 0 ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-gold border-t-transparent" />
            Loading teams from Sleeper…
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {teams.map(t => (
              <button
                key={t.rosterId}
                onClick={() => setCurrentUser(t.rosterId, false)}
                className="group flex min-h-[7.5rem] flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.06] bg-gradient-to-b from-turf-800 to-turf-850 p-3 text-center shadow-card transition-all hover:border-gold/40 active:scale-[0.98]"
              >
                <TeamAvatar team={t} size={48} className="ring-2 ring-transparent transition group-hover:ring-gold/50" />
                <div className="w-full min-w-0">
                  <div className="truncate text-sm font-bold text-chalk">{t.teamName}</div>
                  <div className="truncate text-xs text-dim">{t.displayName}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        <button onClick={() => { setCommishOpen(true); setError(''); }} className="mt-8 w-full rounded-2xl border border-dashed border-white/10 py-4 text-sm font-semibold text-muted hover:text-chalk">
          Commissioner sign-in
        </button>
      </div>

      <Sheet
        open={commishOpen}
        onClose={() => setCommishOpen(false)}
        title="Commissioner"
        footer={<Button variant="primary" block onClick={handleCommish}>Open commissioner tools</Button>}
      >
        <div className="px-5 pb-5">
          <label htmlFor="commish-password" className="mb-2 block text-sm font-semibold text-chalk">Password</label>
          <input
            id="commish-password"
            type="password"
            autoFocus
            value={password}
            onChange={e => { setPassword(e.target.value); setError(''); }}
            onKeyDown={e => e.key === 'Enter' && handleCommish()}
            className="h-12 w-full rounded-xl border border-white/[0.08] bg-black/25 px-4 text-chalk focus:border-gold/60 focus:outline-none"
          />
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        </div>
      </Sheet>
    </div>
  );
}
