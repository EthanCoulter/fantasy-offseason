import React, { useState } from 'react';

// Shared PIN gate used by both MockDraftPage and DraftQueuePage. The same
// PIN protects both — it lives on the manager's `mock_drafts` row. This
// keeps the UX consistent: one private PIN per manager, two private
// surfaces unlocked with it.
//
// `mode` is 'create' (no PIN yet — confirm-pin field is shown) or
// 'unlock' (existing PIN — single field). `onSubmit` is called with
// either { pin } on success or { error } if the local validation fails.
// `onReset` (optional, unlock-only) lets the user nuke their PIN /
// board if they've forgotten it.
//
// `title` and `description` let each surface customize the copy without
// duplicating the input/validation/keyboard wiring.
export default function PinScreen({
  mode,
  onSubmit,
  onReset,
  error,
  title,
  description,
  resetLabel,
}) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const handle = async () => {
    if (pin.length < 4) return onSubmit({ error: 'PIN must be at least 4 digits' });
    if (mode === 'create' && pin !== confirmPin) {
      return onSubmit({ error: 'PINs do not match' });
    }
    onSubmit({ pin });
  };

  const field = 'h-14 w-full rounded-xl border border-white/[0.08] bg-black/25 px-4 text-center font-display text-3xl font-bold tracking-[0.4em] text-chalk placeholder:text-base placeholder:font-body placeholder:font-normal placeholder:tracking-normal placeholder:text-dim focus:border-gold/60 focus:outline-none';
  return (
    <div className="mx-auto max-w-sm space-y-4 rounded-3xl border border-white/[0.06] bg-gradient-to-b from-turf-800 to-turf-850 p-6 shadow-card">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gold/15 text-gold">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        </div>
        <h2 className="font-display text-2xl font-bold text-chalk">{title || (mode === 'create' ? 'Create your PIN' : 'Unlock')}</h2>
        <p className="mt-1 text-sm text-muted">
          {description || (mode === 'create' ? 'Set a PIN to keep this private.' : 'Enter your PIN.')}
        </p>
      </div>

      <input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN (4+ digits)" aria-label="PIN" className={field} onKeyDown={e => e.key === 'Enter' && handle()} />
      {mode === 'create' && (
        <input type="password" inputMode="numeric" autoComplete="off" value={confirmPin} onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))} placeholder="Confirm PIN" aria-label="Confirm PIN" className={field} onKeyDown={e => e.key === 'Enter' && handle()} />
      )}

      {error && <div className="rounded-lg bg-red-500/10 px-3 py-2 text-center text-sm text-red-300">{error}</div>}

      <button onClick={handle} className="h-12 w-full rounded-xl bg-gold font-bold text-turf-900 transition-colors hover:bg-gold-light">
        {mode === 'create' ? 'Create PIN' : 'Unlock'}
      </button>

      {mode === 'unlock' && onReset && (
        <button onClick={onReset} className="w-full pt-1 text-xs text-dim transition-colors hover:text-red-300">
          {resetLabel || 'Forgot PIN? Reset (wipes saved data)'}
        </button>
      )}
    </div>
  );
}
