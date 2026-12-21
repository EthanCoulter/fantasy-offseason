import React, { useEffect, useState } from 'react';
import { posPill } from '../utils/posColors';
import { usePlace, PLACE_COLOR, PLACE_LABEL } from '../utils/podium';

// Shared building blocks for every page. Mobile first: touch targets are at
// least 44px tall, lists are full-width rows, dialogs are bottom sheets on
// phones and centered panels from the md breakpoint up.

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function Page({ title, subtitle, actions, children }) {
  return (
    <div className="space-y-5 md:space-y-6">
      {(title || actions) && (
        <header className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h1 className="font-display font-extrabold text-[2rem] md:text-4xl leading-[0.95] text-chalk">
                {title}
              </h1>
            )}
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

export function Card({ className, children, as: Tag = 'div', ...rest }) {
  return (
    <Tag
      className={cx(
        'rounded-2xl border border-white/[0.06] bg-gradient-to-b from-turf-800 to-turf-850 shadow-card',
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ title, meta, children }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
      <h2 className="font-display text-xl font-bold leading-none text-chalk">{title}</h2>
      {meta && <div className="text-xs font-semibold text-muted">{meta}</div>}
      {children}
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-gold text-turf-900 hover:bg-gold-light active:bg-gold-dark font-bold',
  secondary: 'bg-white/[0.06] text-chalk hover:bg-white/[0.1] border border-white/[0.08] font-semibold',
  sky: 'bg-sky/15 text-sky hover:bg-sky/25 border border-sky/30 font-semibold',
  ghost: 'text-muted hover:text-chalk hover:bg-white/[0.05] font-semibold',
  danger: 'bg-red-500/12 text-red-300 hover:bg-red-500/20 border border-red-400/25 font-semibold',
  solidDanger: 'bg-red-500 text-white hover:bg-red-600 font-bold',
};
const BUTTON_SIZES = {
  sm: 'h-9 px-3 text-sm rounded-lg gap-1.5',
  md: 'h-11 px-4 text-[15px] rounded-xl gap-2',
  lg: 'h-14 px-5 text-base rounded-2xl gap-2',
};

export function Button({ variant = 'secondary', size = 'md', className, block, children, ...rest }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        block && 'w-full',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({ tone = 'neutral', className, children }) {
  const tones = {
    neutral: 'bg-white/[0.07] text-muted',
    gold: 'bg-gold/15 text-gold',
    sky: 'bg-sky/15 text-sky',
    flag: 'bg-flag/15 text-flag',
    red: 'bg-red-500/15 text-red-300',
    live: 'bg-red-500 text-white',
  };
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', tones[tone], className)}>
      {children}
    </span>
  );
}

export function PosChip({ pos, className }) {
  return (
    <span
      className={cx(
        'inline-flex h-6 min-w-[2.25rem] items-center justify-center rounded-md border px-1.5 text-[11px] font-extrabold tracking-wide',
        posPill(pos),
        className
      )}
    >
      {pos || '—'}
    </span>
  );
}

// Sleeper headshot with an initials fallback.
export function PlayerAvatar({ playerId, name, size = 40, className }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?').split(' ').map(w => w[0]).slice(0, 2).join('');
  const style = { width: size, height: size };
  if (!playerId || failed) {
    return (
      <div style={style} className={cx('flex shrink-0 items-center justify-center rounded-full bg-turf-700 text-xs font-bold text-muted', className)}>
        {initials}
      </div>
    );
  }
  return (
    <img
      src={`https://sleepercdn.com/content/nfl/players/thumb/${playerId}.jpg`}
      alt=""
      loading="lazy"
      style={style}
      onError={() => setFailed(true)}
      className={cx('shrink-0 rounded-full bg-turf-700 object-cover', className)}
    />
  );
}

// Small metallic medal: a crown for the champion, 2 / 3 for the others.
export function Medal({ place, size = 18, className }) {
  if (!place) return null;
  const bg = {
    1: 'linear-gradient(135deg,#fff1b8,#ffd36b 45%,#c98a1e)',
    2: 'linear-gradient(135deg,#ffffff,#cfd8e0 50%,#8c99a5)',
    3: 'linear-gradient(135deg,#ffd2ad,#d9925a 50%,#8a4f25)',
  }[place];
  return (
    <span
      title={PLACE_LABEL[place]}
      aria-label={PLACE_LABEL[place]}
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-display font-black text-turf-900 ring-2 ring-turf-900', place === 1 && 'champ-medal', className)}
      style={{ width: size, height: size, background: bg, fontSize: Math.round(size * 0.6) }}
    >
      {place === 1 ? (
        <svg viewBox="0 0 24 24" style={{ width: size * 0.66, height: size * 0.66 }} fill="currentColor" aria-hidden><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></svg>
      ) : place}
    </span>
  );
}

// Team picture. Last season's top three get a metallic ring and a medal
// everywhere their avatar appears; the champion's ring glows.
export function TeamAvatar({ team, size = 40, className, honors = true }) {
  const place = usePlace(honors ? team?.rosterId : null);
  const style = { width: size, height: size };
  const ringStyle = place
    ? { boxShadow: place === 1 ? `0 0 0 2px ${PLACE_COLOR[1]}, 0 0 14px 2px rgba(255,211,107,0.55)` : `0 0 0 2px ${PLACE_COLOR[place]}` }
    : undefined;
  const inner = team?.avatar ? (
    <img src={team.avatar} alt="" style={{ ...style, ...ringStyle }} className={cx('shrink-0 rounded-full object-cover bg-turf-700', place === 1 && 'champ-glow', className)} />
  ) : (
    <div style={{ ...style, ...ringStyle }} className={cx('flex shrink-0 items-center justify-center rounded-full bg-turf-700 font-display font-bold text-gold', place === 1 && 'champ-glow', className)}>
      {(team?.displayName || team?.teamName || '?')[0]?.toUpperCase()}
    </div>
  );
  if (!place || size < 24) return inner;
  return (
    <span className="relative inline-flex shrink-0">
      {inner}
      <Medal place={place} size={Math.max(14, Math.round(size * 0.42))} className="absolute -bottom-1 -right-1" />
    </span>
  );
}

// One-line player row used by keepers, queue, pick lists and trades.
export function PlayerRow({ player, right, onClick, selected, disabled, sub, className }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={disabled ? undefined : onClick}
      disabled={onClick ? disabled : undefined}
      className={cx(
        'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors min-h-[56px]',
        onClick && !disabled && 'hover:bg-white/[0.04] active:bg-white/[0.07]',
        selected && 'bg-gold/[0.09]',
        disabled && 'opacity-40',
        className
      )}
    >
      <PlayerAvatar playerId={player.id} name={player.name} size={40} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-chalk">{player.name}</div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
          <PosChip pos={player.position} className="h-5 min-w-[2rem] text-[10px]" />
          <span>{player.team || player.nflTeam || 'FA'}</span>
          {sub}
        </div>
      </div>
      {right}
    </Tag>
  );
}

export function Segmented({ options, value, onChange, className }) {
  return (
    <div className={cx('flex rounded-xl bg-black/25 p-1', className)} role="tablist">
      {options.map(o => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap',
            value === o.value ? 'bg-turf-600 text-chalk shadow' : 'text-muted hover:text-chalk'
          )}
        >
          {o.label}
          {o.count ? <span className="ml-1.5 rounded-full bg-gold px-1.5 text-[11px] font-bold text-turf-900">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search players', className }) {
  return (
    <div className={cx('relative', className)}>
      <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-xl border border-white/[0.08] bg-black/25 pl-9 pr-3 text-[15px] text-chalk placeholder:text-dim focus:border-gold/60 focus:outline-none"
      />
    </div>
  );
}

export const POSITION_FILTERS = ['ALL', 'QB', 'RB', 'WR', 'TE', 'K', 'DL', 'LB', 'DB'];

export function PosFilter({ value, onChange, options = POSITION_FILTERS }) {
  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 no-scrollbar">
      {options.map(p => (
        <button
          key={p}
          onClick={() => onChange(p)}
          className={cx(
            'h-8 shrink-0 rounded-full px-3 text-xs font-bold transition-colors',
            value === p ? 'bg-chalk text-turf-900' : 'bg-white/[0.06] text-muted hover:text-chalk'
          )}
        >
          {p === 'ALL' ? 'All' : p}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="px-6 py-10 text-center">
      <div className="font-display text-xl font-bold text-chalk">{title}</div>
      {children && <p className="mx-auto mt-1.5 max-w-xs text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ value, label, tone = 'chalk' }) {
  const tones = { chalk: 'text-chalk', gold: 'text-gold', sky: 'text-sky', flag: 'text-flag' };
  return (
    <div className="min-w-0">
      <div className={cx('font-display text-3xl font-extrabold leading-none', tones[tone])}>{value}</div>
      <div className="mt-1 text-xs font-medium text-muted">{label}</div>
    </div>
  );
}

export function Notice({ tone = 'gold', title, children, className }) {
  const tones = {
    gold: 'border-gold/30 bg-gold/[0.08] text-gold',
    sky: 'border-sky/30 bg-sky/[0.08] text-sky',
    flag: 'border-flag/30 bg-flag/[0.08] text-flag',
    red: 'border-red-400/30 bg-red-500/[0.08] text-red-300',
  };
  return (
    <div className={cx('rounded-2xl border px-4 py-3 text-sm', tones[tone], className)}>
      {title && <div className="font-bold">{title}</div>}
      {children && <div className={cx(title && 'mt-0.5', 'opacity-90')}>{children}</div>}
    </div>
  );
}

// Bottom sheet on phones, centered dialog on larger screens.
export function Sheet({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = e => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cx(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/[0.08] bg-turf-850 animate-sheet-up md:rounded-3xl md:animate-pop-in',
          wide ? 'md:max-w-3xl' : 'md:max-w-lg'
        )}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-white/20 md:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-3 md:pt-5">
          <h2 className="font-display text-2xl font-bold leading-none text-chalk">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white/[0.06] hover:text-chalk">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="shrink-0 border-t border-white/[0.06] bg-turf-900/60 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

// ---- Toasts: tiny global event bus so any page can confirm an action ----
const listeners = new Set();
export function toast(message, tone = 'gold') {
  const t = { id: Date.now() + Math.random(), message, tone };
  listeners.forEach(fn => fn(t));
}

export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const fn = t => {
      setItems(prev => [...prev, t]);
      setTimeout(() => setItems(prev => prev.filter(x => x.id !== t.id)), 4200);
    };
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  const tones = {
    gold: 'border-gold/40 bg-turf-800 text-chalk',
    red: 'border-red-400/40 bg-[#2a1414] text-red-200',
    sky: 'border-sky/40 bg-turf-800 text-chalk',
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className={cx('pointer-events-auto max-w-md rounded-xl border px-4 py-3 text-sm font-semibold shadow-card animate-toast-in', tones[t.tone] || tones.gold)}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function formatClock(secs) {
  const s = Math.max(0, secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
