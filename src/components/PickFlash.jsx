import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../store';
import { posPill } from '../utils/posColors';
import { splitName } from '../utils/names';
import { MEME_TIERS } from '../utils/memePicks';
import { TeamAvatar, PosChip, cx } from './ui';

const POSITION_NAME = {
  QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end', K: 'Kicker', DEF: 'Defense',
  DL: 'Defensive line', DE: 'Defensive end', DT: 'Defensive tackle', NT: 'Nose tackle',
  LB: 'Linebacker', ILB: 'Linebacker', OLB: 'Linebacker',
  DB: 'Defensive back', CB: 'Cornerback', S: 'Safety', FS: 'Safety', SS: 'Safety',
};

const pickNo = p => `${p.round}.${String(p.slot).padStart(2, '0')}`;

function Headshot({ pick, className }) {
  const [failed, setFailed] = useState(false);
  if (failed || !pick.playerId) {
    const initials = (pick.playerName || '?').split(' ').map(w => w[0]).slice(0, 2).join('');
    return <div className={cx('flex items-center justify-center font-display display-slant font-black text-ink-950/60', className)}>{initials}</div>;
  }
  return (
    <img
      src={`https://sleepercdn.com/content/nfl/players/${pick.playerId}.jpg`}
      alt=""
      onError={() => setFailed(true)}
      className={cx('object-cover object-top', className)}
    />
  );
}

// Full-screen announcement for a pick that just came in. Rendered on the body:
// inside a page, the page's own spacing would push a full-screen layer down.
export default function PickFlash({ flash, onDismiss }) {
  const teams = useStore(s => s.teams);
  if (flash?.phase !== 'big') return null;
  const { pick, meme, durationMs } = flash;
  const team = teams.find(t => t.rosterId === pick.rosterId);
  const tier = meme && MEME_TIERS[meme.tier];
  const { first, last } = splitName(pick.playerName);
  const longest = Math.max(...last.split(/[\s-]/).map(w => w.length));

  return createPortal(
    <div className="fixed inset-0 z-[85] flex cursor-pointer items-center justify-center bg-ink-950/90 p-4" onClick={onDismiss} role="dialog" aria-label={`${team?.teamName || 'A team'} drafted ${pick.playerName}`}>
      <div key={`${pick.pickIndex}_${pick.playerId}`} className="w-full max-w-[26rem] animate-pick-slam md:w-[min(90vw,150vh,1500px)] md:max-w-none">
        <div className="overflow-hidden rounded-[28px] bg-ink-800 shadow-float">
          <div className="flex flex-col md:flex-row md:items-stretch">
            <div className={cx('relative h-52 shrink-0 overflow-hidden md:h-auto md:min-h-[min(27vw,46vh)] md:w-[40%]', posPill(pick.position))}>
              <div className="absolute inset-x-0 top-2 text-center font-display display-slant text-[5.5rem] font-black leading-none tracking-tighter text-ink-950/15 tabular md:top-[1vw] md:text-[min(13vw,22vh)]" aria-hidden>{pickNo(pick)}</div>
              <Headshot pick={pick} className="absolute inset-x-0 bottom-0 mx-auto h-[88%] w-full text-7xl md:h-[84%]" />
              <span className="absolute inset-y-0 -right-10 hidden w-16 -skew-x-6 bg-ink-800 md:block" aria-hidden />
            </div>

            <div className="relative flex min-w-0 flex-1 flex-col justify-center bg-ink-800 p-5 md:-ml-0.5 md:py-[2.4vw] md:pl-[1vw] md:pr-[2.6vw]">
              <div className="flex items-center gap-3">
                <TeamAvatar team={team} size={44} />
                <div className="min-w-0">
                  <div className="truncate font-display text-lg font-extrabold leading-tight text-chalk md:text-[min(2.1vw,3.6vh)]">{team?.teamName || 'Unknown team'}</div>
                  <div className="text-[13px] font-semibold text-muted tabular md:text-[min(1.15vw,2vh)]">Pick {pickNo(pick)}, #{pick.pickIndex + 1} overall</div>
                </div>
              </div>
              <div className="mt-4 font-display display-slant font-black tracking-tight text-chalk md:mt-[1.6vw]">
                {first && <div className="text-2xl leading-none text-muted md:text-[min(2.8vw,4.8vh)]">{first}</div>}
                <div className={cx('mt-1 break-words leading-[0.92]', longest > 10 ? 'text-[2.5rem] md:text-[min(5vw,8.6vh)]' : 'text-[3.4rem] md:text-[min(7vw,12vh)]')}>{last}</div>
              </div>
              <div className="mt-4 flex items-center gap-2.5 text-[15px] font-semibold text-chalk md:mt-[1.4vw] md:text-[min(1.5vw,2.6vh)]">
                <PosChip pos={pick.position} />
                <span>{POSITION_NAME[pick.position] || pick.position}{pick.nflTeam ? `, ${pick.nflTeam}` : ', free agent'}</span>
              </div>
            </div>
          </div>

          {tier && (
            <div className={cx('relative flex items-center gap-4 px-5 py-4 text-ink-950 md:gap-[1.6vw] md:px-[2.4vw] md:py-[1.5vw]', tier.bg)}>
              <span className="meme-wiggle shrink-0 text-5xl leading-none md:text-[min(6vw,10vh)]" aria-hidden>{tier.emoji}</span>
              <div className="min-w-0">
                <div className="font-display display-slant text-[1.65rem] font-black leading-none tracking-tight md:text-[min(3.2vw,5.5vh)]">{meme.title}</div>
                <div className="mt-1.5 text-[15px] font-semibold leading-snug md:text-[min(1.55vw,2.7vh)]">{meme.message}</div>
              </div>
            </div>
          )}

          <div className="h-1.5 bg-ink-950" aria-hidden>
            <div className={cx('pick-countdown h-full', tier ? 'bg-chalk' : posPill(pick.position))} style={{ animationDuration: `${durationMs}ms` }} />
          </div>
        </div>
        <div className="mt-3 text-center text-[13px] font-semibold text-muted">Tap to close</div>
      </div>
    </div>,
    document.body
  );
}

// What the announcement shrinks to: the last pick, until the next one lands.
export function LastPickCard({ flash }) {
  const teams = useStore(s => s.teams);
  if (flash?.phase !== 'small') return null;
  const { pick, meme } = flash;
  const team = teams.find(t => t.rosterId === pick.rosterId);
  const tier = meme && MEME_TIERS[meme.tier];
  return (
    <div className="flex items-stretch overflow-hidden rounded-panel border border-line bg-ink-800">
      <div className={cx('relative w-24 shrink-0 overflow-hidden', posPill(pick.position))}>
        <Headshot pick={pick} className="absolute inset-x-0 bottom-0 h-[92%] w-full text-2xl" />
        <span className="absolute inset-y-0 -right-2.5 w-4 -skew-x-6 bg-ink-800" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 py-3 pl-2 pr-3">
        <div className="text-xs font-semibold text-muted tabular">Last pick, {pickNo(pick)}</div>
        <div className="truncate font-display display-slant text-xl font-black leading-tight text-chalk">{pick.playerName}</div>
        <div className="mt-1 flex items-center gap-2 text-[13px] text-muted">
          <PosChip pos={pick.position} className="h-5 min-w-[2rem] text-[10px]" />
          <span className="truncate">to <span className="font-semibold text-chalk">{team?.teamName || 'Unknown team'}</span></span>
        </div>
      </div>
      {tier && <span className="flex items-center pr-4 text-3xl" title={meme.title} aria-label={meme.title}>{tier.emoji}</span>}
    </div>
  );
}
