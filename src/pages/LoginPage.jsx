import React, { useState } from 'react';
import useStore, { COMMISSIONER_PASSWORD, LEAGUE_ID, LEAGUE_NAME, SEASON } from '../store';

export default function LoginPage() {
  const { teams, setCurrentUser } = useStore();
  const [selected, setSelected] = useState('');
  const [commishMode, setCommishMode] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = () => {
    if (commishMode) {
      if (password === COMMISSIONER_PASSWORD) {
        setCurrentUser('commissioner', true);
      } else {
        setError('That password doesn’t match. Check with the commissioner.');
      }
      return;
    }
    if (!selected) { setError('Choose your team to continue.'); return; }
    setCurrentUser(Number(selected), false);
  };

  const tabClass = (on) =>
    `pb-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
      on ? 'border-[#e3a83d] text-[#f3f0e4]' : 'border-transparent text-[#a3b8ab] hover:text-[#f3f0e4]'
    }`;

  return (
    <div className="min-h-screen flex items-center justify-center p-5">
      <div className="w-full max-w-md">
        <header className="mb-8">
          <h1 className="font-display font-black text-[#e3a83d] leading-[0.82] text-[4.25rem] sm:text-[5.25rem]">
            {LEAGUE_NAME}
          </h1>
          <p className="mt-4 text-[#a3b8ab] text-base max-w-xs">
            The <span className="text-[#f3f0e4] font-semibold">{SEASON}</span> offseason: set keepers, make trades and run the draft.
          </p>
        </header>

        <div className="bg-[#11231a] border border-[#284636] rounded-xl p-6">
          <div className="flex gap-6 mb-6 border-b border-[#284636]" role="tablist">
            <button role="tab" aria-selected={!commishMode} onClick={() => { setCommishMode(false); setError(''); }} className={tabClass(!commishMode)}>
              Manager
            </button>
            <button role="tab" aria-selected={commishMode} onClick={() => { setCommishMode(true); setError(''); }} className={tabClass(commishMode)}>
              Commissioner
            </button>
          </div>

          {!commishMode ? (
            <div>
              <label htmlFor="team-select" className="block text-sm font-semibold text-[#f3f0e4] mb-2">
                Your team
              </label>
              {teams.length === 0 ? (
                <div className="flex items-center gap-2 py-4 text-[#a3b8ab] text-sm">
                  <div className="animate-spin w-4 h-4 border-2 border-[#e3a83d] border-t-transparent rounded-full" />
                  Loading teams from Sleeper…
                </div>
              ) : (
                <select
                  id="team-select"
                  value={selected}
                  onChange={e => { setSelected(e.target.value); setError(''); }}
                  className="w-full bg-[#183026] border border-[#284636] rounded-lg px-4 py-3 text-[#f3f0e4] text-sm focus:outline-none focus:border-[#e3a83d] transition-colors cursor-pointer"
                >
                  <option value="">Choose your team</option>
                  {teams.map(t => (
                    <option key={t.rosterId} value={t.rosterId}>
                      {t.teamName} ({t.displayName})
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div>
              <label htmlFor="commish-password" className="block text-sm font-semibold text-[#f3f0e4] mb-2">
                Commissioner password
              </label>
              <input
                id="commish-password"
                type="password"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                className="w-full bg-[#183026] border border-[#284636] rounded-lg px-4 py-3 text-[#f3f0e4] text-sm focus:outline-none focus:border-[#e3a83d] transition-colors"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-red-300 bg-red-400/10 rounded-lg px-3 py-2">{error}</p>
          )}

          <button
            onClick={handleLogin}
            disabled={!commishMode && !selected}
            className="w-full mt-6 py-3 rounded-lg bg-[#e3a83d] text-[#0c1a13] font-bold text-base hover:bg-[#f0bd5a] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {commishMode ? 'Open commissioner tools' : 'Go to my team'}
          </button>
        </div>

        <p className="mt-4 text-xs text-[#6f8a7b]">
          Synced with Sleeper league {LEAGUE_ID}
        </p>
      </div>
    </div>
  );
}
