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
    if (tv || !clockRef.current) return;
    const el = clockRef.current;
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
    <div className={cx('grid min-w-0 gap-[3px]', tv ? 'h-full' : '')}
      style={{
        gridTemplateColumns: `${tv ? '2.2vw' : '2rem'} repeat(12, minmax(0, 1fr))`,
        gridTemplateRows: tv ? `auto repeat(${ROUNDS}, minmax(0, 1fr))` : undefined,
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
              const byOther = m.rosterId !== columnTeam;
                            return (
                <div key={key}
                  className={cx('relative flex min-w-0 flex-col justify-between overflow-hidden rounded-lg px-1.5', posPill(m.position), tv ? 'py-[0.35vh]' : 'min-h-[64px] py-1.5',
                    key === lastKey && 'board-just-picked', m.rosterId === me && 'ring-2 ring-chalk', places[m.rosterId] && `board-podium board-podium-${places[m.rosterId]}`)}
                  title={`${pickNo(r, slot)} ${m.playerName} (${m.position}${m.nflTeam ? `, ${m.nflTeam}` : ''}) to ${teamById(m.rosterId)?.teamName || ''}`}
                >
                  <div className={cx('flex items-baseline justify-between gap-1 font-semibold opacity-75', tv ? 'text-[min(0.68vw,1.2vh)]' : 'text-[10px]')}>
                    <span>{pickNo(r, slot)}</span>
                    <span className="truncate">{m.position}{m.nflTeam ? ` · ${m.nflTeam}` : ''}</span>
                  </div>
                  <div className="min-w-0 leading-[1.05]">
                    {first && <div className={cx('truncate font-semibold', tv ? 'text-[min(0.75vw,1.35vh)] [@media(max-height:900px)]:hidden' : 'text-[11px]')}>{first}</div>}
                    <div className={cx('line-clamp-2 break-words font-black leading-[1] tracking-tight', tv ? 'text-[min(1.05vw,1.95vh)]' : 'text-[13.5px]')}>{last.replace('-', '-\u200b')}</div>
                  </div>
                  {places[m.rosterId] && <Medal place={places[m.rosterId]} size={tv ? 13 : 15} className="absolute bottom-0.5 right-0.5" />}
                  {byOther && (
                    <div className={cx('-mx-1.5 truncate bg-ink-950/80 px-1.5 font-bold text-chalk', tv ? 'text-[min(0.66vw,1.15vh)]' : 'mt-1 text-[10px]')}>
                      to {shortName(m.rosterId)}
                    </div>
                  )}
                  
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
                    {traded && <div className={cx('truncate font-bold text-signal-light', tv ? 'text-[min(0.7vw,1.25vh)]' : 'text-[10px]')}>to {shortName(owner)}</div>}
                  </>
                )}
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}
