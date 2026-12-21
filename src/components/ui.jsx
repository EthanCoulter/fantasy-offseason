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
    <div className="space-y-4 md:space-y-6">
      {(title || actions) && (
        <header className="flex items-end justify-between gap-3 pb-1">
          <div className="min-w-0">
            {title && (
              <h1 className="font-display display-slant text-[2.1rem] font-black leading-[0.95] tracking-tight text-chalk md:text-[2.75rem]">
                {title}
              </h1>
            )}
            {subtitle && <p className="mt-2 max-w-prose text-[14px] leading-snug text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

// Flat solid panel. Hierarchy comes from surface tone, not shadows.
export function Card({ className, children, as: Tag = 'div', ...rest }) {
  return (
    <Tag className={cx('rounded-panel border border-line bg-ink-800', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, meta, children }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-4">
      <h2 className="font-display text-[17px] font-extrabold leading-none text-chalk">{title}</h2>
      {meta && <div className="text-xs font-medium text-muted">{meta}</div>}
      {children}
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-cash text-ink-950 hover:bg-cash-light font-bold disabled:bg-ink-600 disabled:text-muted',
  secondary: 'bg-ink-700 text-chalk hover:bg-ink-600 font-semibold',
  sky: 'bg-sky/15 text-sky hover:bg-sky/25 font-semibold',
  ghost: 'text-muted hover:text-chalk hover:bg-ink-700 font-semibold',
  danger: 'bg-signal/12 text-signal-light hover:bg-signal/20 font-semibold',
  solidDanger: 'bg-signal text-chalk hover:bg-signal-light font-bold',
};
const BUTTON_SIZES = {
  sm: 'h-9 px-3.5 text-[13px] rounded-full gap-1.5',
  md: 'h-11 px-4 text-[15px] rounded-[14px] gap-2',
  lg: 'h-[52px] px-5 text-[16px] rounded-2xl gap-2',
};

export function Button({ variant = 'secondary', size = 'md', className, block, children, ...rest }) {
  return (
    <button
      type="button"
      className={cx(
        'press inline-flex items-center justify-center whitespace-nowrap disabled:pointer-events-none',
        variant === 'primary' ? '' : 'disabled:opacity-40',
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

const TONE_ALIAS = { gold: 'cash', flag: 'signal' };
const tone = t => TONE_ALIAS[t] || t;

export function Badge({ tone: t = 'neutral', className, children }) {
  const tones = {
    neutral: 'bg-ink-700 text-muted',
    cash: 'bg-cash/15 text-cash',
    sky: 'bg-sky/15 text-sky',
    signal: 'bg-signal/15 text-signal-light',
    red: 'bg-signal/15 text-signal-light',
    live: 'bg-signal text-chalk',
  };
  return (
    <span className={cx('inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold', tones[tone(t)], className)}>
      {children}
    </span>
  );
}

export function PosChip({ pos, className }) {
  return (
    <span
      className={cx(
        'inline-flex h-6 min-w-[2.25rem] items-center justify-center rounded-[6px] border px-1.5 text-[11px] font-extrabold',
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
      <div style={style} className={cx('flex shrink-0 items-center justify-center rounded-full bg-ink-700 text-xs font-bold text-muted', className)}>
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
      className={cx('shrink-0 rounded-full bg-ink-700 object-cover', className)}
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
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-display font-black text-ink-900 ring-2 ring-ink-900', place === 1 && 'champ-medal', className)}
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
    <img src={team.avatar} alt="" style={{ ...style, ...ringStyle }} className={cx('shrink-0 rounded-full object-cover bg-ink-700', place === 1 && 'champ-glow', className)} />
  ) : (
    <div style={{ ...style, ...ringStyle }} className={cx('flex shrink-0 items-center justify-center rounded-full bg-ink-700 font-display font-bold text-cash', place === 1 && 'champ-glow', className)}>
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
        'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors min-h-[58px]',
        onClick && !disabled && 'hover:bg-ink-750 active:bg-ink-700',
        selected && 'bg-cash/[0.08]',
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
    <div className={cx('flex rounded-full border border-line bg-ink-850 p-1', className)} role="tablist">
      {options.map(o => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition-colors',
            value === o.value ? 'bg-chalk text-ink-950' : 'text-muted hover:text-chalk'
          )}
        >
          {o.label}
          {o.count ? <span className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cash px-1 text-[11px] font-bold text-ink-950">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search players', className }) {
  return (
    <div className={cx('relative', className)}>
      <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" fill="none" stroke="currentColor" strokeWidth="2.2">
        <circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-[14px] border border-transparent bg-ink-700 pl-10 pr-3 text-[15px] text-chalk placeholder:text-dim focus:border-cash/60 focus:outline-none"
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
            'press h-8 shrink-0 rounded-full px-3.5 text-[12px] font-bold',
            value === p ? 'bg-chalk text-ink-950' : 'bg-ink-700 text-muted hover:text-chalk'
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
      <div className="font-display text-lg font-extrabold text-chalk">{title}</div>
      {children && <p className="mx-auto mt-1.5 max-w-xs text-sm leading-snug text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ value, label, tone: t = 'chalk' }) {
  const tones = { chalk: 'text-chalk', cash: 'text-cash', sky: 'text-sky', signal: 'text-signal' };
  return (
    <div className="min-w-0">
      <div className={cx('font-display display-slant text-3xl font-black leading-none tabular', tones[tone(t)])}>{value}</div>
      <div className="mt-1.5 text-xs font-medium text-muted">{label}</div>
    </div>
  );
}

// Inline message: a colored edge, not a tinted box.
export function Notice({ tone: t = 'cash', title, children, className }) {
  const tones = {
    cash: 'border-l-cash [&_.notice-title]:text-cash',
    sky: 'border-l-sky [&_.notice-title]:text-sky',
    signal: 'border-l-signal [&_.notice-title]:text-signal-light',
    red: 'border-l-signal [&_.notice-title]:text-signal-light',
  };
  return (
    <div className={cx('rounded-[14px] border border-line border-l-[3px] bg-ink-800 px-4 py-3 text-[14px] leading-snug', tones[tone(t)], className)}>
      {title && <div className="notice-title font-bold">{title}</div>}
      {children && <div className={cx(title && 'mt-0.5', title ? 'text-muted' : 'text-chalk/90')}>{children}</div>}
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
    <div className="fixed inset-0 z-[90] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink-950/75 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cx(
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-ink-800 animate-sheet-up md:rounded-[28px] md:animate-pop-in',
          wide ? 'md:max-w-3xl' : 'md:max-w-lg'
        )}
      >
        <div className="mx-auto mt-2.5 h-[5px] w-9 shrink-0 rounded-full bg-ink-500 md:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-3 md:pt-5">
          <h2 className="font-display text-[22px] font-extrabold leading-none text-chalk">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="press -mr-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-ink-700 text-muted hover:text-chalk">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="shrink-0 border-t border-line bg-ink-850 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

// ---- Toasts: tiny global event bus so any page can confirm an action ----
const listeners = new Set();
export function toast(message, t = 'cash') {
  const item = { id: Date.now() + Math.random(), message, tone: tone(t) };
  listeners.forEach(fn => fn(item));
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
  const dots = { cash: 'bg-cash', red: 'bg-signal', signal: 'bg-signal', sky: 'bg-sky' };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+78px)] z-[95] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full bg-chalk py-2.5 pl-3.5 pr-4 text-[14px] font-semibold text-ink-950 shadow-float animate-toast-in">
          <span className={cx('h-2 w-2 shrink-0 rounded-full', dots[t.tone] || dots.cash)} />
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ---- Confirm sheet: an in-app replacement for window.confirm() ----
// await confirmSheet({ title, message, confirmLabel, danger }) -> true / false
const confirmListeners = new Set();
export function confirmSheet(opts) {
  if (!confirmListeners.size) return Promise.resolve(window.confirm([opts.title, opts.message].filter(Boolean).join('\n\n')));
  return new Promise(resolve => confirmListeners.forEach(fn => fn({ ...opts, resolve })));
}

// Drop-in for window.confirm(text): long prompts become the sheet body.
export function ask(text, opts = {}) {
  const str = String(text);
  const [first, ...rest] = str.split('\n\n');
  const short = first.length <= 64;
  return confirmSheet({
    title: short ? first : 'Are you sure?',
    message: short ? rest.join('\n\n') : str,
    confirmLabel: 'Continue',
    danger: /delete|clear|wipe|permanent|cannot be undone|overwrite|reset/i.test(str),
    ...opts,
  });
}

export function ConfirmHost() {
  const [req, setReq] = useState(null);
  useEffect(() => {
    const fn = r => setReq(r);
    confirmListeners.add(fn);
    return () => confirmListeners.delete(fn);
  }, []);
  const close = ok => { req?.resolve(ok); setReq(null); };
  return (
    <Sheet open={!!req} onClose={() => close(false)} title={req?.title || 'Are you sure?'}>
      {req && (
        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {req.message && <div className="whitespace-pre-line text-[15px] leading-relaxed text-muted">{req.message}</div>}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button size="lg" onClick={() => close(false)}>{req.cancelLabel || 'Cancel'}</Button>
            <Button size="lg" variant={req.danger ? 'solidDanger' : 'primary'} onClick={() => close(true)}>{req.confirmLabel || 'Confirm'}</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

export function formatClock(secs) {
  const s = Math.max(0, secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
