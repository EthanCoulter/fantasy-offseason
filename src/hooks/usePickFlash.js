import { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../store';
import { playMemeSound, playPickChime } from '../utils/draftSounds';

const PICK_MS = 5000;
const MEME_MS = 10000;
// Later rounds move fast enough that a chime on every pick gets old.
const CHIME_ROUNDS = 3;

// Announces each new pick: a full-screen card ('big') that shrinks to an
// inline "last pick" card ('small'). Shared by every live draft screen.
export function usePickFlash() {
  const picks = useStore(s => s.draftState.picks);
  const memePicks = useStore(s => s.memePicks);
  const [flash, setFlash] = useState(null);
  const seenRef = useRef(null);

  useEffect(() => {
    const idx = (picks || []).length - 1;
    const pick = picks?.[idx];
    const prev = seenRef.current;
    if (prev && prev.idx === idx && prev.playerId === pick?.playerId) return;
    seenRef.current = { idx, playerId: pick?.playerId };
    if (!pick) { setFlash(null); return; }

    // Not news: the page just opened, the draft just finished loading, or a
    // pick was undone and this is the one before it.
    const isNews = !!prev && idx >= prev.idx && !(prev.idx === -1 && idx > 0);
    const meme = memePicks?.[pick.playerId] || null;
    setFlash({ phase: isNews ? 'big' : 'small', pick, meme, durationMs: meme ? MEME_MS : PICK_MS });
    if (!isNews) return;
    if (meme) playMemeSound(meme.tier);
    else if (pick.round <= CHIME_ROUNDS) playPickChime();
  }, [picks, memePicks]);

  const shrink = useCallback(() => setFlash(f => (f?.phase === 'big' ? { ...f, phase: 'small' } : f)), []);

  const bigPick = flash?.phase === 'big' ? flash.pick : null;
  const durationMs = flash?.durationMs;
  useEffect(() => {
    if (!bigPick) return;
    const t = setTimeout(shrink, durationMs);
    return () => clearTimeout(t);
  }, [bigPick, durationMs, shrink]);

  return { flash, dismissFlash: shrink };
}
