import React from 'react';
import useStore from '../store';
import { timeoutsLeft, hasPendingOffer } from '../utils/tradeTimeouts';
import { Button, ask, toast, cx } from './ui';

// Calls a timeout for `rosterId`, or ends the one that's running.
// `clock` is the page's useDraftClock() result.
export function TimeoutButton({ rosterId, clock, className, ...buttonProps }) {
  const { draftState, teams, trades, currentUser, callTradeTimeout, endTradeTimeout } = useStore();
  if (!draftState.timeouts || !clock.running) return null;
  const isCommish = !!currentUser?.isCommissioner;
  const run = async action => {
    const res = await action();
    if (res?.success === false) toast(res.errors?.[0] || 'That didn’t save. Try again.', 'red');
  };

  if (clock.pauseActive) {
    if (!isCommish && clock.pauseByRoster !== currentUser?.rosterId) return null;
    return <Button {...buttonProps} className={className} onClick={() => run(endTradeTimeout)}>End timeout</Button>;
  }

  const left = timeoutsLeft(draftState, rosterId);
  const allowed = isCommish || clock.currentSlot?.currentRosterId === rosterId || hasPendingOffer(trades, rosterId);
  const teamName = teams.find(t => t.rosterId === rosterId)?.teamName || 'this team';
  const call = async () => {
    const whose = isCommish ? `${teamName} has` : 'You have';
    if (await ask(`Call a trade timeout?\n\nThe pick clock stops for 3 minutes. ${whose} ${left} left.`, { confirmLabel: 'Call timeout' })) {
      run(() => callTradeTimeout({ rosterId }));
    }
  };
  return (
    <>
      <Button {...buttonProps} className={className} disabled={left <= 0 || !allowed} onClick={call}>
        Trade timeout ({left} left)
      </Button>
      {!isCommish && left > 0 && !allowed && (
        <p className="-mt-2 text-center text-xs text-muted">Opens on your pick, or when you have a trade offer pending.</p>
      )}
    </>
  );
}

export function TimeoutBanner({ clock, className }) {
  const teams = useStore(s => s.teams);
  if (!clock.pauseActive) return null;
  const team = teams.find(t => t.rosterId === clock.pauseByRoster);
  return (
    <div className={cx('flex items-center gap-4 rounded-panel bg-sky px-5 py-3.5 text-ink-950', className)}>
      <div className="font-display display-slant text-4xl font-black leading-none tabular">{clock.pauseLabel}</div>
      <div className="min-w-0">
        <div className="font-display text-lg font-extrabold leading-tight">Trade timeout</div>
        <div className="text-[13px] font-semibold leading-snug">{team?.teamName || 'A manager'} stopped the clock. It resumes at {clock.label}.</div>
      </div>
    </div>
  );
}
