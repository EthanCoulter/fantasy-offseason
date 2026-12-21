import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useStore, { LOTTERY_SIZE, LOTTERY_SPIN_MS, lotteryProbabilities, pickHolder, SEASON, LEAGUE_NAME } from '../store';
import { Page, Card, CardHeader, Button, Notice, TeamAvatar, toast, cx } from '../components/ui';

// Wedge colors, one per lottery team (slot 1..4).
const WEDGE = ['#e3a83d', '#7ec3ea', '#ff7a45', '#62d098'];
const PEG_DEG = 15; // a rim peg every 15° — each one "clicks" past the pointer

const ORDINAL = n => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const PRESETS = [
  { label: 'Standard', odds: [50, 25, 15, 10] },
  { label: 'Steep', odds: [60, 25, 10, 5] },
  { label: 'Gentle', odds: [40, 30, 20, 10] },
  { label: 'Even', odds: [25, 25, 25, 25] },
];

// ---------- Sound (WebAudio; no files to load) ----------
let audioCtx = null;
function getAudio() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function blip(freq, dur, gain = 0.05, type = 'square', when = 0) {
  const ctx = getAudio();
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
const tick = () => blip(1700, 0.03, 0.04);
const fanfare = () => {
  [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.22, 0.07, 'triangle', i * 0.11));
  blip(1047, 0.6, 0.06, 'triangle', 0.46);
};

// ---------- Wheel ----------
function wedgePath(cx0, cy0, r, a0, a1) {
  const rad = a => ((a - 90) * Math.PI) / 180;
  const x0 = cx0 + r * Math.cos(rad(a0));
  const y0 = cy0 + r * Math.sin(rad(a0));
  const x1 = cx0 + r * Math.cos(rad(a1));
  const y1 = cy0 + r * Math.sin(rad(a1));
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${cx0} ${cy0} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}

function Wheel({ segments, teamsById, colorFor, angle, spinning, highlight }) {
  const total = segments.reduce((s, x) => s + x.weight, 0) || 1;
  let acc = 0;
  const arcs = segments.map(seg => {
    const span = (seg.weight / total) * 360;
    const a0 = acc;
    acc += span;
    return { ...seg, a0, a1: acc, span };
  });
  const C = 200;
  const R = 186;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[420px]">
      {/* glow */}
      <div className={cx('absolute inset-[6%] rounded-full blur-2xl transition-opacity duration-500', spinning ? 'opacity-70' : 'opacity-30')} style={{ background: 'radial-gradient(circle, rgba(227,168,61,0.55), transparent 70%)' }} />
      <svg viewBox="0 0 400 400" className="relative h-full w-full drop-shadow-[0_18px_30px_rgba(0,0,0,0.55)]" role="img" aria-label="Lottery wheel">
        {/* outer ring */}
        <circle cx={C} cy={C} r={198} fill="#0a1510" />
        <circle cx={C} cy={C} r={196} fill="none" stroke="#e3a83d" strokeWidth="3" />
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '200px 200px' }}>
          {arcs.length === 1 ? (
            <circle cx={C} cy={C} r={R} fill={colorFor(arcs[0].rosterId)} />
          ) : (
            arcs.map(a => (
              <path
                key={a.rosterId}
                d={wedgePath(C, C, R, a.a0, a.a1)}
                fill={colorFor(a.rosterId)}
                stroke="#0a1510"
                strokeWidth="3"
                opacity={highlight && highlight !== a.rosterId ? 0.35 : 1}
              />
            ))
          )}
          {/* subtle inner shading */}
          <circle cx={C} cy={C} r={R} fill="url(#wheelShade)" />
          {/* labels */}
          {arcs.map(a => {
            const mid = a.a0 + a.span / 2;
            const team = teamsById[a.rosterId];
            const name = (team?.teamName || '').slice(0, a.span < 50 ? 10 : 16);
            return (
              <g key={`l-${a.rosterId}`} transform={`rotate(${mid} ${C} ${C})`}>
                <text
                  x={C}
                  y={C - R * 0.56}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${mid % 360 < 180 ? -90 : 90} ${C} ${C - R * 0.56})`}
                  fill="#0a1510"
                  style={{ fontFamily: "'Big Shoulders Display', sans-serif", fontWeight: 800, fontSize: a.span < 40 ? 15 : 20, letterSpacing: '0.02em' }}
                >
                  {name}
                </text>
                <text
                  x={C}
                  y={C - R * 0.88}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#0a1510"
                  style={{ fontFamily: "'Big Shoulders Display', sans-serif", fontWeight: 900, fontSize: 18 }}
                >
                  {Math.round((a.weight / total) * 100)}%
                </text>
              </g>
            );
          })}
          {/* rim pegs */}
          {Array.from({ length: 360 / PEG_DEG }, (_, i) => {
            const a = ((i * PEG_DEG - 90) * Math.PI) / 180;
            return <circle key={i} cx={C + 191 * Math.cos(a)} cy={C + 191 * Math.sin(a)} r="3" fill="#f3f0e4" opacity="0.85" />;
          })}
        </g>
        <defs>
          <radialGradient id="wheelShade" cx="50%" cy="50%" r="50%">
            <stop offset="55%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.28" />
          </radialGradient>
        </defs>
        {/* hub */}
        <circle cx={C} cy={C} r="40" fill="#0c1a13" stroke="#e3a83d" strokeWidth="3" />
        <text x={C} y={C + 1} textAnchor="middle" dominantBaseline="middle" fill="#e3a83d" style={{ fontFamily: "'Big Shoulders Display', sans-serif", fontWeight: 900, fontSize: 22 }}>
          {SEASON}
        </text>
      </svg>
      {/* pointer */}
      <svg viewBox="0 0 40 48" className={cx('absolute left-1/2 top-[-2%] w-[10%] -translate-x-1/2 drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]', spinning && 'animate-[pointer-wiggle_120ms_ease-in-out_infinite]')}>
        <path d="M20 46 L4 8 Q20 -4 36 8 Z" fill="#f3f0e4" stroke="#0a1510" strokeWidth="2.5" />
        <circle cx="20" cy="13" r="4" fill="#e3a83d" />
      </svg>
    </div>
  );
}

function Confetti({ burstKey }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        id: `${burstKey}-${i}`,
        left: Math.random() * 100,
        delay: Math.random() * 0.4,
        dur: 1.8 + Math.random() * 1.4,
        rot: Math.random() * 360,
        color: WEDGE[i % WEDGE.length],
        w: 6 + Math.random() * 6,
      })),
    [burstKey]
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" aria-hidden>
      {pieces.map(p => (
        <span
          key={p.id}
          className="absolute top-[-20px] block rounded-[2px] animate-[confetti-fall_var(--d)_cubic-bezier(.2,.6,.4,1)_var(--delay)_both]"
          style={{ left: `${p.left}%`, width: p.w, height: p.w * 0.45, background: p.color, transform: `rotate(${p.rot}deg)`, '--d': `${p.dur}s`, '--delay': `${p.delay}s` }}
        />
      ))}
    </div>
  );
}

export default function LotteryPage() {
  const {
    currentUser, teams, draftPositions, lottery, teamAssets,
    setLotteryOdds, startLottery, spinLottery, applyLottery, resetLottery, setDraftPositionsFromStandings,
  } = useStore();
  const isCommish = !!currentUser?.isCommissioner;

  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.rosterId, t])), [teams]);

  // Who's in the lottery: a snapshot once started, otherwise the teams
  // sitting in draft slots 1..4 right now.
  const slotTeams = useMemo(() => {
    const bySlot = {};
    Object.entries(draftPositions).forEach(([rid, pos]) => { bySlot[pos] = Number(rid); });
    return Array.from({ length: LOTTERY_SIZE }, (_, i) => bySlot[i + 1] ?? null);
  }, [draftPositions]);
  const started = lottery.participants.length === LOTTERY_SIZE;
  const participants = started ? lottery.participants : slotTeams;
  const ready = participants.every(Boolean);

  const colorFor = useCallback(rid => WEDGE[Math.max(0, participants.indexOf(rid))] || '#3a5c4a', [participants]);

  // ---------- Odds editor (local draft, saved on blur / preset) ----------
  const [draftOdds, setDraftOdds] = useState(lottery.odds);
  useEffect(() => { setDraftOdds(lottery.odds); }, [lottery.odds]);
  const oddsTotal = draftOdds.reduce((a, b) => a + (Number(b) || 0), 0);
  const oddsDirty = draftOdds.some((v, i) => Number(v) !== lottery.odds[i]);
  const oddsLocked = lottery.results.length > 0;
  const probs = useMemo(() => lotteryProbabilities(draftOdds.map(n => Number(n) || 0)), [draftOdds]);

  const saveOdds = async (next = draftOdds) => {
    const total = next.reduce((a, b) => a + (Number(b) || 0), 0);
    if (total !== 100) { toast(`Odds add up to ${total}%. Make them total 100%.`, 'red'); return; }
    await setLotteryOdds(next);
    toast('Odds saved');
  };

  // ---------- Spin animation, synced from the shared spin record ----------
  const [angle, setAngle] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [burst, setBurst] = useState(null);
  const [soundOn, setSoundOn] = useState(true);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  const lastSpinAt = useRef(null);
  const rafRef = useRef(null);
  const firstRender = useRef(true);

  useEffect(() => {
    const spin = lottery.spin;
    if (!spin) {
      lastSpinAt.current = null;
      setAngle(0);
      firstRender.current = false;
      return;
    }
    if (spin.at === lastSpinAt.current) return;
    lastSpinAt.current = spin.at;

    const final = spin.rotation % 360;
    const age = Date.now() - spin.at;
    // Opening the page long after a spin: just show where it landed.
    if (firstRender.current && age > LOTTERY_SPIN_MS) {
      firstRender.current = false;
      setAngle(final);
      return;
    }
    firstRender.current = false;
    if (age > LOTTERY_SPIN_MS + 15000) { setAngle(final); return; }

    // Play the full spin locally from 0 so every viewer gets the show.
    cancelAnimationFrame(rafRef.current);
    setAnimating(true);
    const startT = performance.now();
    let lastPeg = 0;
    const step = now => {
      const t = Math.min(1, (now - startT) / LOTTERY_SPIN_MS);
      const eased = 1 - Math.pow(1 - t, 4);
      const a = spin.rotation * eased;
      setAngle(a);
      const peg = Math.floor(a / PEG_DEG);
      if (peg !== lastPeg) { lastPeg = peg; if (soundRef.current) tick(); }
      if (t < 1) rafRef.current = requestAnimationFrame(step);
      else {
        setAngle(final);
        setAnimating(false);
        setBurst(spin.at);
        if (soundRef.current) fanfare();
        setTimeout(() => setBurst(b => (b === spin.at ? null : b)), 3600);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, [lottery.spin]);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // During a spin, hide the result it is about to reveal.
  const revealed = animating && lottery.spin ? lottery.spin.pick - 1 : lottery.results.length;
  const visibleResults = lottery.results.slice(0, revealed);
  const done = lottery.results.length === LOTTERY_SIZE && !animating;

  // Wedges: the in-flight spin's field, otherwise everyone still in the hat.
  const wheelSegments = useMemo(() => {
    // After a spin, keep showing that spin's field (so the pointer still
    // sits on the winner) until the next spin starts.
    if (lottery.spin) return lottery.spin.segments;
    return participants.filter(Boolean).map((rid, i) => ({ rosterId: rid, weight: Math.max(0, Number(draftOdds[i]) || 0) }));
  }, [lottery.spin, participants, draftOdds]);

  const landedOn = !animating && lottery.spin ? lottery.spin.winner : null;
  const nextPick = lottery.results.length + 1;

  const [present, setPresent] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      getAudio(); // unlock audio on the click
      const r = await fn();
      if (r && r.success === false) toast(r.error || 'Something went wrong', 'red');
      else if (okMsg) toast(okMsg);
    } finally {
      setBusy(false);
    }
  };

  const onApply = () => {
    if (!window.confirm('Lock in picks 1–4 from the lottery? This rewrites draft slots 1–4.')) return;
    run(applyLottery, 'Draft order updated');
  };
  const onReset = () => {
    if (!window.confirm('Clear the lottery results and start over?')) return;
    run(resetLottery, 'Lottery reset');
  };
  const onStandings = () => {
    if (!window.confirm('Set all 12 draft slots from Sleeper’s regular-season standings? Worst record picks 1st.')) return;
    run(setDraftPositionsFromStandings, 'Draft slots set from standings');
  };

  // ---------- Pieces ----------
  const resultsBoard = (
    <div className="space-y-2.5">
      {Array.from({ length: LOTTERY_SIZE }, (_, i) => {
        const rid = visibleResults[i];
        const team = rid ? teamsById[rid] : null;
        const fromSlot = rid ? participants.indexOf(rid) + 1 : null;
        const moved = fromSlot ? fromSlot - (i + 1) : 0;
        const isNext = !rid && i === revealed && started;
        return (
          <div
            key={i}
            className={cx(
              'flex items-center gap-3 rounded-2xl border px-3 py-3 transition-all',
              rid ? 'border-white/[0.08] bg-white/[0.04] animate-pop-in' : 'border-dashed border-white/[0.1]',
              isNext && 'border-gold/50 bg-gold/[0.05]'
            )}
          >
            <div className={cx('flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-display leading-none', rid ? 'text-turf-900' : 'bg-white/[0.04] text-dim')} style={rid ? { background: colorFor(rid) } : undefined}>
              <span className="text-[10px] font-bold opacity-80">PICK</span>
              <span className="text-2xl font-black">{i + 1}</span>
            </div>
            {team ? (
              <>
                <TeamAvatar team={team} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-xl font-bold leading-tight text-chalk">{team.teamName}</div>
                  <div className="text-xs text-muted">Finished {ORDINAL(13 - fromSlot)}</div>
                  {(() => {
                    const holder = pickHolder(teamAssets, rid, 1);
                    return holder && holder !== rid ? (
                      <div className="truncate text-xs font-semibold text-flag">1st-rounder owned by {teamsById[holder]?.teamName}</div>
                    ) : null;
                  })()}
                </div>
                {moved !== 0 && (
                  <span className={cx('rounded-full px-2 py-1 text-xs font-bold', moved > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
                    {moved > 0 ? `▲ ${moved}` : `▼ ${-moved}`}
                  </span>
                )}
              </>
            ) : (
              <div className="text-sm font-semibold text-dim">{isNext ? (animating ? 'Spinning…' : 'Up next') : 'To be drawn'}</div>
            )}
          </div>
        );
      })}
    </div>
  );

  const spinControls = isCommish && started && !lottery.applied && (
    <div className="flex flex-col gap-2">
      {!done ? (
        <Button variant="primary" size="lg" block disabled={busy || animating} onClick={() => run(spinLottery)}>
          {animating ? 'Spinning…' : `Spin for pick #${nextPick}`}
        </Button>
      ) : (
        <Button variant="primary" size="lg" block disabled={busy} onClick={onApply}>Lock in draft order</Button>
      )}
    </div>
  );

  const stage = (
    <div className={cx('grid gap-6', present ? 'lg:grid-cols-[1.2fr_1fr] items-center' : 'md:grid-cols-[1.1fr_1fr] md:items-start')}>
      <div className="relative">
        {landedOn && !done && (
          <div className="mb-3 text-center font-display text-2xl font-extrabold text-gold animate-pop-in">
            {teamsById[landedOn]?.teamName} gets pick #{lottery.spin.pick}
          </div>
        )}
        {done && (
          <div className="mb-3 text-center font-display text-2xl font-extrabold text-gold animate-pop-in">
            {teamsById[lottery.results[0]]?.teamName} wins the #1 pick
          </div>
        )}
        {!landedOn && !done && (
          <div className="mb-3 text-center font-display text-2xl font-extrabold text-chalk">
            {started ? (animating ? 'Here we go…' : `Drawing pick #${nextPick}`) : 'The bottom four go in the hat'}
          </div>
        )}
        <Wheel
          segments={wheelSegments}
          teamsById={teamsById}
          colorFor={colorFor}
          angle={angle}
          spinning={animating}
          highlight={landedOn}
        />
        <div className="mt-5">{spinControls}</div>
      </div>
      <div>{resultsBoard}</div>
    </div>
  );

  // ---------- Render ----------
  if (present) {
    return (
      <div className="fixed inset-0 z-[55] overflow-y-auto bg-turf-950" style={{ backgroundImage: 'radial-gradient(90% 60% at 50% 0%, rgba(227,168,61,0.16), transparent 60%)' }}>
        <div className="mx-auto flex min-h-full max-w-6xl flex-col px-4 py-6 md:px-10 md:py-10">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <div className="font-display text-4xl font-black leading-none text-gold md:text-6xl">{SEASON} Draft Lottery</div>
              <div className="mt-1 text-sm text-muted md:text-base">{LEAGUE_NAME}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setSoundOn(s => !s)}>{soundOn ? 'Sound on' : 'Sound off'}</Button>
              <Button variant="secondary" size="sm" onClick={() => setPresent(false)}>Exit</Button>
            </div>
          </div>
          <div className="flex-1">{stage}</div>
        </div>
        {burst && <Confetti burstKey={burst} />}
      </div>
    );
  }

  return (
    <Page
      title="Draft lottery"
      subtitle="The four worst finishers spin for picks 1–4."
      actions={
        <Button variant="secondary" size="sm" onClick={() => setPresent(true)} disabled={!ready}>
          Stream view
        </Button>
      }
    >
      {!ready && (
        <Notice tone="sky" title="Set draft slots 1–4 first">
          The lottery uses the teams in draft slots 1–4 (finished 12th, 11th, 10th and 9th).
          {isCommish ? ' Set them on the Commish tab, or fill all 12 slots from Sleeper standings.' : ' The commissioner hasn’t set them yet.'}
          {isCommish && (
            <div className="mt-3">
              <Button variant="sky" size="sm" onClick={onStandings} disabled={busy}>Fill from Sleeper standings</Button>
            </div>
          )}
        </Notice>
      )}

      {lottery.applied && (
        <Notice tone="gold" title="Lottery complete">
          Picks 1–4 are locked into the {SEASON} draft order.
        </Notice>
      )}

      {ready && <Card className="p-4 md:p-6">{stage}</Card>}

      {/* Odds */}
      <Card>
        <CardHeader title="Odds" meta={oddsLocked ? 'Locked after the first spin' : isCommish ? `${oddsTotal}% of 100%` : null} />
        <div className="px-4 pb-2 text-sm text-muted">
          Chance of landing the #1 pick. Later picks are drawn from whoever is left, in the same proportions.
        </div>
        {isCommish && !oddsLocked && (
          <div className="-mx-0 flex gap-1.5 overflow-x-auto px-4 py-2 no-scrollbar">
            {PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => { setDraftOdds(p.odds); saveOdds(p.odds); }}
                className={cx('h-8 shrink-0 rounded-full px-3 text-xs font-bold', p.odds.every((v, i) => v === Number(draftOdds[i])) ? 'bg-chalk text-turf-900' : 'bg-white/[0.06] text-muted hover:text-chalk')}
              >
                {p.label} {p.odds.join('/')}
              </button>
            ))}
          </div>
        )}
        <div className="divide-y divide-white/[0.05]">
          {Array.from({ length: LOTTERY_SIZE }, (_, i) => {
            const rid = participants[i];
            const team = rid ? teamsById[rid] : null;
            return (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: WEDGE[i] }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-chalk">{team?.teamName || `Slot ${i + 1}`}</div>
                  <div className="text-xs text-muted">
                    Finished {ORDINAL(12 - i)} · #1 {Math.round(probs[i][0] * 100)}% · top 2 {Math.round((probs[i][0] + probs[i][1]) * 100)}%
                  </div>
                </div>
                {isCommish && !oddsLocked ? (
                  <div className="flex items-center gap-1">
                    <button aria-label="Lower odds" className="h-10 w-10 rounded-lg bg-white/[0.06] text-lg font-bold text-chalk active:bg-white/[0.1]" onClick={() => setDraftOdds(o => o.map((v, j) => (j === i ? Math.max(0, Number(v) - 5) : v)))}>−</button>
                    <label className="relative">
                      <span className="sr-only">Odds for {team?.teamName || `slot ${i + 1}`}</span>
                      <input
                        inputMode="numeric"
                        value={draftOdds[i]}
                        onChange={e => { const v = e.target.value.replace(/[^0-9]/g, '').slice(0, 3); setDraftOdds(o => o.map((x, j) => (j === i ? v : x))); }}
                        className="h-10 w-14 rounded-lg border border-white/[0.08] bg-black/25 pr-4 text-center font-display text-xl font-bold text-chalk focus:border-gold/60 focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-dim">%</span>
                    </label>
                    <button aria-label="Raise odds" className="h-10 w-10 rounded-lg bg-white/[0.06] text-lg font-bold text-chalk active:bg-white/[0.1]" onClick={() => setDraftOdds(o => o.map((v, j) => (j === i ? Math.min(100, Number(v) + 5) : v)))}>+</button>
                  </div>
                ) : (
                  <div className="font-display text-2xl font-extrabold text-chalk">{lottery.odds[i]}%</div>
                )}
              </div>
            );
          })}
        </div>
        {isCommish && !oddsLocked && (
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] px-4 py-3">
            <span className={cx('text-sm font-semibold', oddsTotal === 100 ? 'text-muted' : 'text-red-300')}>
              Total {oddsTotal}%{oddsTotal !== 100 && ' — needs to be 100%'}
            </span>
            <Button variant="primary" size="sm" disabled={!oddsDirty || oddsTotal !== 100} onClick={() => saveOdds()}>Save odds</Button>
          </div>
        )}
      </Card>

      {/* Chance table */}
      <Card>
        <CardHeader title="Every outcome" />
        <div className="overflow-x-auto px-4 pb-4">
          <table className="w-full min-w-[320px] text-sm tabular">
            <thead>
              <tr className="text-left text-xs text-dim">
                <th className="py-2 pr-2 font-semibold">Team</th>
                {Array.from({ length: LOTTERY_SIZE }, (_, j) => <th key={j} className="px-1 py-2 text-right font-semibold">Pick {j + 1}</th>)}
              </tr>
            </thead>
            <tbody>
              {probs.map((row, i) => (
                <tr key={i} className="border-t border-white/[0.05]">
                  <td className="max-w-[9rem] truncate py-2 pr-2 font-semibold text-chalk">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: WEDGE[i] }} />
                    {teamsById[participants[i]]?.teamName || `Slot ${i + 1}`}
                  </td>
                  {row.map((p, j) => (
                    <td key={j} className="px-1 py-2 text-right text-muted">
                      <span className={cx(p >= 0.5 && 'font-bold text-chalk')}>{(p * 100).toFixed(1)}%</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {isCommish && (
        <Card className="p-4">
          <div className="flex flex-wrap gap-2">
            {!started && <Button variant="primary" disabled={!ready || busy || oddsDirty || oddsTotal !== 100} onClick={() => run(startLottery, 'Lottery is live — open Stream view')}>Start lottery</Button>}
            {started && <Button variant="danger" disabled={busy || animating} onClick={onReset}>Reset lottery</Button>}
            <Button variant="ghost" disabled={busy || started} onClick={onStandings}>Fill slots from Sleeper standings</Button>
            <Button variant="ghost" onClick={() => setSoundOn(s => !s)}>{soundOn ? 'Sound on' : 'Sound off'}</Button>
          </div>
          {oddsDirty && !started && <div className="mt-2 text-xs text-flag">Save the odds before starting.</div>}
        </Card>
      )}

      {burst && <Confetti burstKey={burst} />}
    </Page>
  );
}
