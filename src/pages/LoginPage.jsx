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
    <div className="min-h-[100dvh] px-4 pb-12 pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="mx-auto w-full max-w-lg">
        <header className="mb-8 pt-4">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 -skew-x-6 items-center justify-center rounded-[10px] bg-cash font-display text-[20px] font-black italic text-ink-950"><span className="skew-x-6">$</span></span>
            <span className="rounded-full bg-ink-700 px-3 py-1 text-[12px] font-semibold text-muted">{SEASON} offseason</span>
          </div>
          <h1 className="mt-5 font-display display-slant text-[3.4rem] font-black leading-[0.88] tracking-tight text-chalk sm:text-[4.25rem]">
            {LEAGUE_NAME}
          </h1>
          <p className="mt-3 max-w-xs text-[15px] leading-snug text-muted">Keepers, trades, the lottery and the draft, all in one place.</p>
        </header>

        <h2 className="mb-2.5 px-1 text-[13px] font-semibold text-muted">Pick your team</h2>
        {teams.length === 0 ? (
          <div className="flex items-center gap-2 rounded-panel bg-ink-800 px-4 py-6 text-sm text-muted">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-cash border-t-transparent" />
            Loading teams from Sleeper…
          </div>
        ) : (
          <div className="overflow-hidden rounded-panel border border-line bg-ink-800">
            {teams.map((t, i) => (
              <button
                key={t.rosterId}
                onClick={() => setCurrentUser(t.rosterId, false)}
                className={`flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-ink-750 active:bg-ink-700 ${i > 0 ? 'border-t border-line' : ''}`}
              >
                <TeamAvatar team={t} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold text-chalk">{t.teamName}</div>
                  <div className="truncate text-[13px] text-dim">{t.displayName}</div>
                </div>
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-dim" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="m8 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ))}
          </div>
        )}

        <button onClick={() => { setCommishOpen(true); setError(''); }} className="press mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-panel bg-ink-800 text-[14px] font-semibold text-muted hover:text-chalk">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></svg>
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
            className="h-12 w-full rounded-[14px] border border-transparent bg-ink-700 px-4 text-chalk focus:border-cash/60 focus:outline-none"
          />
          {error && <p role="alert" className="mt-3 text-sm font-medium text-signal-light">{error}</p>}
        </div>
      </Sheet>
    </div>
  );
}
