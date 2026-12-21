import React, { useEffect, useRef } from 'react';
import useStore from '../store';
import { usePodium, PODIUM_SEASON, PLACE_LABEL, PLACE_COLOR } from '../utils/podium';
import { TeamAvatar, Medal, cx } from './ui';

// Fireworks on a canvas that fills its (relative) parent. Pauses when the
// tab is hidden and draws nothing for people who prefer reduced motion.
export function Fireworks({ className, intensity = 1 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    const colors = ['#ffd36b', '#fff1b8', '#e3a83d', '#7ec3ea', '#ff7a45', '#f3f0e4'];
    let w = 0; let h = 0; let raf = 0; let last = performance.now(); let nextBurst = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const particles = [];
    const rockets = [];

    const resize = () => {
      const r = canvas.parentElement.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement);

    const burst = (x, y) => {
      const color = colors[Math.floor(Math.random() * colors.length)];
      const count = 34 + Math.floor(Math.random() * 20);
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.2;
        const sp = 1.2 + Math.random() * 2.4;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color, size: 1.4 + Math.random() * 1.4 });
      }
    };
    const launch = () => {
      const x = w * (0.15 + Math.random() * 0.7);
      const ty = h * (0.12 + Math.random() * 0.4);
      rockets.push({ x, y: h, vy: -(h - ty) / 38, ty });
    };

    const frame = now => {
      const dt = Math.min(2.5, (now - last) / 16.7);
      last = now;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      if (now > nextBurst) { launch(); nextBurst = now + (700 + Math.random() * 900) / intensity; }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt;
        ctx.fillStyle = '#fff1b8';
        ctx.fillRect(r.x - 1, r.y, 2, 6);
        if (r.y <= r.ty) { burst(r.x, r.y); rockets.splice(i, 1); }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += 0.035 * dt; p.vx *= 0.985; p.vy *= 0.985;
        p.life -= 0.012 * dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    const start = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); };
    const onVis = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    document.addEventListener('visibilitychange', onVis);
    start();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [intensity]);
  return <canvas ref={ref} aria-hidden className={cx('pointer-events-none absolute inset-0', className)} />;
}

// "Last season's podium": 2nd · 1st · 3rd on steps, fireworks behind the champ.
export function Podium({ compact = false }) {
  const teams = useStore(s => s.teams);
  const { ready, order } = usePodium();
  if (!ready || order.length < 3) return null;
  const byId = id => teams.find(t => t.rosterId === id);
  const steps = [
    { place: 2, h: compact ? 'h-14' : 'h-20' },
    { place: 1, h: compact ? 'h-20' : 'h-28' },
    { place: 3, h: compact ? 'h-10' : 'h-14' },
  ];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#ffd36b]/25 bg-gradient-to-b from-[#2a2410] via-turf-850 to-turf-900 shadow-card">
      <Fireworks />
      <div className="relative px-4 pt-4">
        <div className="text-center">
          <div className="font-display text-2xl font-extrabold leading-none champ-text">{PODIUM_SEASON} final standings</div>
        </div>
        <div className="mt-4 grid grid-cols-3 items-end gap-2">
          {steps.map(({ place, h }) => {
            const team = byId(order[place - 1]);
            const big = place === 1;
            return (
              <div key={place} className="flex min-w-0 flex-col items-center">
                {big && (
                  <svg viewBox="0 0 24 24" className="mb-1 h-7 w-7 champ-glow" fill="#ffd36b" aria-hidden><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></svg>
                )}
                <TeamAvatar team={team} size={big ? (compact ? 56 : 72) : (compact ? 42 : 52)} />
                <div className={cx('mt-2 w-full truncate text-center font-display font-bold leading-tight', big ? 'text-lg champ-text' : 'text-sm text-chalk')}>
                  {team?.teamName}
                </div>
                <div className="w-full truncate text-center text-[11px] text-muted">{team?.displayName}</div>
                <div
                  className={cx('mt-2 flex w-full flex-col items-center justify-start rounded-t-xl pt-2', h)}
                  style={{ background: `linear-gradient(180deg, ${PLACE_COLOR[place]}55, ${PLACE_COLOR[place]}14)`, boxShadow: `inset 0 1px 0 ${PLACE_COLOR[place]}aa` }}
                >
                  <span className="font-display text-3xl font-black leading-none" style={{ color: PLACE_COLOR[place] }}>{place}</span>
                  {!compact && <span className="mt-0.5 text-[10px] font-bold text-chalk/80">{PLACE_LABEL[place]}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Banner for the signed-in manager's own Home screen.
export function PlaceBanner({ place }) {
  if (!place) return null;
  const text = { 1: `${PODIUM_SEASON} League Champion`, 2: `${PODIUM_SEASON} Runner-up`, 3: `${PODIUM_SEASON} 3rd place` }[place];
  return (
    <div className="flex items-center gap-2 rounded-full px-3 py-1.5" style={{ background: `${PLACE_COLOR[place]}22`, boxShadow: `inset 0 0 0 1px ${PLACE_COLOR[place]}66` }}>
      <Medal place={place} size={20} />
      <span className={cx('text-sm font-bold', place === 1 ? 'champ-text' : '')} style={place === 1 ? undefined : { color: PLACE_COLOR[place] }}>{text}</span>
    </div>
  );
}
