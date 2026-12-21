import React, { useEffect, useMemo, useRef } from 'react';
import { ROUNDS } from '../store';
import { TeamAvatar, Medal, cx } from './ui';
import { posPill } from '../utils/posColors';

const SLOTS = Array.from({ length: 12 }, (_, i) => i + 1);
const ROUND_LIST = Array.from({ length: ROUNDS }, (_, i) => i + 1);

const pickNo = (r, s) => `${r}.${String(s).padStart(2, '0')}`;

function splitName(full = '') {
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return { first: '', last: full };
  // Keep suffixes with the last name: "Marvin Harrison Jr."
  const suffix = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(parts[parts.length - 1]);
  const lastCount = suffix && parts.length > 2 ? 2 : 1;
  return { first: parts.slice(0, -lastCount).join(' '), last: parts.slice(-lastCount).join(' ') };
}

/**
 * The draft board as a 12-column grid that always fits the width it's given
 * (no sideways scrolling). Columns are draft slots, headed by the team that
 * owns that slot. Drafted players fill their cell in their position color,
 * the way a physical draft board is stickered.
 *
 * mode="page": normal page, rows grow to fit.
 * mode="tv":   fills its parent's height exactly; all 14 rounds on screen.
 */
export default function BigBoard({ mode = 'page', pickMatrix, made, onClock, lastPick, rankToTeam, teamById, shortName, places, me, skipped }) {
  const tv = mode === 'tv';
  const clockRef = useRef(null);

  // In page mode, bring the round on the clock into view when it changes.
  useEffect(() => {
    if (!clockRef.current) return;
    const el = clockRef.current;
    if (tv) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    const r = el.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight - 40) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [tv, onClock?.round, onClock?.slot]);

  const lastKey = lastPick ? `${lastPick.round}_${lastPick.slot}` : null;

  const header = useMemo(() => SLOTS.map(slot => {
    const team = teamById(rankToTeam[slot]);
    return (
      <div key={slot} className={cx('relative flex min-w-0 flex-col items-center gap-1 rounded-t-xl bg-ink-850 px-1 text-center', tv ? 'py-[0.6vh]' : 'py-2', places[team?.rosterId] && 'bg-medal/10')}>
        <div className="flex items-center gap-1">
          <TeamAvatar team={team} size={tv ? 20 : 22} />
          <span className={cx('font-semibold text-dim', tv ? 'text-[min(0.7vw,1.25vh)]' : 'text-[10px]')}>Pick {slot}</span>
          {places[team?.rosterId] && <Medal place={places[team.rosterId]} size={14} />}
        </div>
        <div className={cx('line-clamp-2 w-full break-words font-bold leading-[1.1] text-chalk', tv ? 'text-[min(0.85vw,1.55vh)]' : 'text-[11.5px]')}>{team?.teamName || '—'}</div>
      </div>
    );
  }), [tv, rankToTeam, teamById, places]);

  return (
    // Page mode: cards never get narrower than ~78px; a window too narrow for
    // that scrolls sideways instead of crushing the text. Laptops fit as is.
    <div className={tv ? 'h-full overflow-y-auto overscroll-contain pr-1' : '-mx-1 overflow-x-auto px-1 pb-1'}>
    <div className={cx('grid gap-[3px]', tv ? 'min-w-0' : 'min-w-[1000px]')}
      style={{
        gridTemplateColumns: `${tv ? '2.2vw' : '2rem'} repeat(12, minmax(0, 1fr))`,
        gridTemplateRows: tv ? `auto repeat(${ROUNDS}, minmax(3.25rem, auto))` : undefined,
      }}
    >
      <div />
      {header}

      {ROUND_LIST.map(r => (
        <React.Fragment key={r}>
          <div className={cx('flex items-center justify-center font-display display-slant font-black', onClock?.round === r ? 'text-cash' : 'text-dim', tv ? 'text-[min(1.4vw,2.4vh)]' : 'text-lg')}>{r}</div>
          {SLOTS.map(slot => {
            const key = `${r}_${slot}`;
            const m = made[key];
            const cell = pickMatrix[r]?.[slot];
            const columnTeam = rankToTeam[slot];
            const isClock = onClock && onClock.round === r && onClock.slot === slot;
            const isSkipped = !m && skipped?.has(key);

            if (m) {
              const { first, last } = splitName(m.playerName);
              // Traded = made with a pick that started out as another team's.
              const fromId = cell?.originalOwner ?? columnTeam;
              const traded = fromId != null && m.rosterId !== fromId;
              const drafter = teamById(m.rosterId)?.teamName || '—';
              const place = places[m.rosterId];
              return (
                <div key={key}
                  className={cx('relative flex min-w-0 flex-col overflow-hidden rounded-lg', posPill(m.position), !tv && 'min-h-[92px]',
                    key === lastKey && 'board-just-picked', m.rosterId === me && 'ring-2 ring-chalk', place && `board-podium board-podium-${place}`)}
                  title={`${pickNo(r, slot)}: ${m.playerName} (${m.position}${m.nflTeam ? `, ${m.nflTeam}` : ''}) drafted by ${drafter}${traded ? `, with ${teamById(fromId)?.teamName || 'another team'}'s traded pick` : ''}`}
                >
                  {/* Pick number and position */}
                  <div className={cx('flex items-center justify-between gap-1 px-1.5 pt-1 font-black tabular', tv ? 'text-[clamp(10px,0.7vw,15px)]' : 'text-[11px]')}>
                    <span>{pickNo(r, slot)}</span>
                    <span className="flex items-center gap-0.5">
                      {place && <Medal place={place} size={tv ? 12 : 13} />}
                      {m.position}
                    </span>
                  </div>

                  {/* Player */}
                  <div className="min-w-0 flex-1 px-1.5 leading-[1.05]">
                    {first && <div className={cx('truncate font-semibold', tv ? 'text-[clamp(10px,0.66vw,14px)]' : 'text-[11px]')}>{first}</div>}
                    <div className={cx('line-clamp-2 break-words font-black leading-[1] tracking-tight', tv ? 'text-[clamp(13px,1vw,22px)]' : 'text-[13.5px]')}>{last.replace('-', '-\u200b')}</div>
                    <div className={cx('truncate font-semibold opacity-70', tv ? 'text-[clamp(9px,0.6vw,13px)]' : 'text-[10px]')}>{m.nflTeam || 'FA'}</div>
                  </div>

                  {/* Team that made the pick; red with a swap mark when it was a traded pick */}
                  <div className={cx('flex min-w-0 items-start gap-1 px-1.5 font-bold', traded ? 'bg-signal text-ink-950' : 'bg-ink-950/85 text-chalk',
                    'mt-1 py-1 leading-[1.15]', tv ? 'text-[clamp(10px,0.66vw,14px)]' : 'text-[10px]')}>
                    {traded && (
                      <svg viewBox="0 0 16 16" className={cx('mt-px shrink-0', tv ? 'h-3 w-3' : 'h-2.5 w-2.5')} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-label="Traded pick">
                        <path d="M2 5h10l-3-3M14 11H4l3 3" />
                      </svg>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block line-clamp-2 break-words">{drafter}</span>
                      {traded && <span className="block line-clamp-2 break-words font-semibold opacity-80">via {teamById(fromId)?.teamName || '—'}</span>}
                    </span>
                  </div>
                </div>
              );
            }

            const owner = cell?.currentOwner;
            const traded = cell && owner !== columnTeam;
            return (
              <div key={key} ref={isClock ? clockRef : undefined}
                className={cx('flex min-w-0 flex-col justify-center rounded-lg px-1.5 text-center', tv ? 'py-[0.35vh]' : 'min-h-[64px] py-1.5',
                  isClock ? 'board-on-clock bg-cash text-ink-950' : isSkipped ? 'bg-ink-900 text-dim' : 'bg-ink-800 text-dim',
                  !isClock && owner === me && 'ring-1 ring-inset ring-cash/50')}
              >
                {isClock ? (
                  <>
                    <div className={cx('font-black', tv ? 'text-[min(0.95vw,1.7vh)]' : 'text-[12px]')}>On the clock</div>
                    <div className={cx('truncate font-semibold', tv ? 'text-[min(0.75vw,1.3vh)]' : 'text-[11px]')}>{owner ? shortName(owner) : ''}</div>
                  </>
                ) : isSkipped ? (
                  <div className={cx(tv ? 'text-[min(0.7vw,1.25vh)]' : 'text-[10px]')}>{pickNo(r, slot)} skipped</div>
                ) : (
                  <>
                    <div className={cx('font-semibold', tv ? 'text-[min(0.7vw,1.25vh)]' : 'text-[10px]')}>{pickNo(r, slot)}</div>
                    {traded && <div className={cx('font-bold leading-tight text-signal-light', tv ? 'line-clamp-2 break-words text-[clamp(10px,0.62vw,13px)]' : 'line-clamp-2 break-words text-[10px]')} title={teamById(owner)?.teamName}>to {teamById(owner)?.teamName || shortName(owner)}</div>}
                  </>
                )}
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
    </div>
  );
}
