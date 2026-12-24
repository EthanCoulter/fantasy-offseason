import { useEffect, useMemo, useRef, useState } from 'react';
import useStore, { clockSecondsForRound, projectDraftOrder } from '../store';
import { pausedMs, pauseMsLeft } from '../utils/tradeTimeouts';

const mmss = secs => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

// One-second ticker for clock readouts.
export function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// Everything a screen needs to show the live pick clock. During a trade
// timeout it holds still, then carries on from the same number.
export function useDraftClock() {
  const { draftState, draftOrder, keepers, teams, bonusPlayers } = useStore();
  const now = useNow();
  const projection = useMemo(
    () => projectDraftOrder(draftOrder, draftState.picks || [], keepers, teams, bonusPlayers),
    [draftOrder, draftState.picks, keepers, teams, bonusPlayers]
  );
  const currentSlot = projection.find(s => s.status === 'pending') || null;
  const clockSecs = currentSlot ? clockSecondsForRound(currentSlot.round) : 0;
  const pickStart = draftState.currentPickStartTime;
  const elapsed = pickStart ? Math.floor((now - pickStart - pausedMs(draftState, now)) / 1000) : 0;
  const running = !!draftState.isActive && !!currentSlot && !!pickStart;
  const remaining = running ? Math.min(clockSecs, Math.max(0, clockSecs - elapsed)) : clockSecs;
  const pauseSecs = running ? Math.ceil(pauseMsLeft(draftState, now) / 1000) : 0;
  const pauseActive = pauseSecs > 0;
  return {
    projection,
    currentSlot,
    clockSecs,
    remaining,
    running,
    pauseActive,
    pauseByRoster: pauseActive ? draftState.timeouts.pause.byRoster : null,
    pauseLabel: mmss(pauseSecs),
    timerDanger: running && !pauseActive && remaining <= 15 && remaining > 0,
    timerExpired: running && !pauseActive && remaining === 0,
    label: mmss(remaining),
  };
}

// "Auto-pick at 0:00" setting, shared by every screen in this browser.
const AUTO_KEY = 'autoPickOnExpire';
const AUTO_EVENT = 'autoPickOnExpire:change';
const readAuto = () => { try { return localStorage.getItem(AUTO_KEY) !== 'off'; } catch { return true; } };

export function useAutoOnExpire() {
  const [on, setOn] = useState(readAuto);
  useEffect(() => {
    const sync = () => setOn(readAuto());
    window.addEventListener(AUTO_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(AUTO_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  const toggle = () => {
    try { localStorage.setItem(AUTO_KEY, readAuto() ? 'off' : 'on'); } catch {}
    window.dispatchEvent(new Event(AUTO_EVENT));
  };
  return [on, toggle];
}

/**
 * Runs the draft clock's automatic actions on the commissioner's screen,
 * whatever page is open (draft room, board, TV mode, anything):
 *  - at 0:00, pick for the team on the clock (their queue, then best available)
 *  - if the team on the clock changes without a pick (a trade or keeper edit
 *    filled their roster), give the next team a fresh clock.
 * Mounted once in the app shell for the commissioner. Duplicate screens are
 * safe: every auto-pick is pinned to its pick number and saves are versioned.
 */
export function DraftAutopilot() {
  const { draftState, autoPickBPA, resetPickClock } = useStore();
  const { currentSlot, timerExpired } = useDraftClock();
  const [autoOnExpire] = useAutoOnExpire();
  const picksCount = (draftState.picks || []).length;

  const lastSlotRef = useRef(null);
  const lastCountRef = useRef(0);
  useEffect(() => {
    const slotKey = currentSlot ? `${currentSlot.round}_${currentSlot.slot}` : null;
    if (draftState.isActive && currentSlot && lastSlotRef.current != null
      && lastSlotRef.current !== slotKey && lastCountRef.current === picksCount) {
      resetPickClock();
    }
    lastSlotRef.current = slotKey;
    lastCountRef.current = picksCount;
  }, [draftState.isActive, currentSlot, picksCount, resetPickClock]);

  const firedRef = useRef(null);
  useEffect(() => {
    if (!autoOnExpire || !timerExpired || !currentSlot || !draftState.currentPickStartTime) return;
    const key = `${currentSlot.pickIndex}_${draftState.currentPickStartTime}`;
    if (firedRef.current === key) return;
    firedRef.current = key;
    const expected = currentSlot.pickIndex;
    setTimeout(() => {
      // A timeout called in the last moment wins; try again once it's over.
      if (pauseMsLeft(useStore.getState().draftState, Date.now()) > 0) { firedRef.current = null; return; }
      autoPickBPA({ expectedPickIndex: expected });
    }, 1500);
  }, [autoOnExpire, timerExpired, currentSlot, draftState.currentPickStartTime, autoPickBPA]);

  return null;
}
