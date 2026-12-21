import React, { useEffect, useMemo, useState } from 'react';
import useStore, { projectDraftOrder, SEASON, LEAGUE_NAME } from '../store';
import MyTeamPage from '../pages/MyTeamPage';
import KeepersPage from '../pages/KeepersPage';
import TradePage from '../pages/TradePage';
import LeaguePage from '../pages/LeaguePage';
import CommissionerPage from '../pages/CommissionerPage';
import DraftBoardPage from '../pages/DraftBoardPage';
import MockDraftPage from '../pages/MockDraftPage';
import DraftRoomPage from '../pages/DraftRoomPage';
import DraftPickPage from '../pages/DraftPickPage';
import DraftQueuePage from '../pages/DraftQueuePage';
import LotteryPage from '../pages/LotteryPage';
import { Sheet, Toaster, TeamAvatar, cx } from './ui';

// ---- Icons (inline so they inherit currentColor) ----
const I = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  swap: <><path d="M7 7h12l-3-3" /><path d="M17 17H5l3 3" /></>,
  draft: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></>,
  more: <><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>,
  league: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  wheel: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" /></>,
  crown: <path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" />,
  room: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></>,
  exit: <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
};
function Icon({ name, className }) {
  const filled = name === 'more';
  return (
    <svg viewBox="0 0 24 24" className={cx('h-6 w-6', className)} fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {I[name]}
    </svg>
  );
}

const MANAGER_NAV = [
  { id: 'team', label: 'Home', icon: 'home' },
  { id: 'keepers', label: 'Keepers', icon: 'star' },
  { id: 'trades', label: 'Trades', icon: 'swap' },
  { id: 'draft', label: 'Draft', icon: 'draft' },
  { id: 'league', label: 'League', icon: 'league', more: true },
  { id: 'lottery', label: 'Lottery', icon: 'wheel', more: true },
];

const COMMISH_NAV = [
  { id: 'commissioner', label: 'Commish', icon: 'crown' },
  { id: 'lottery', label: 'Lottery', icon: 'wheel' },
  { id: 'draftroom', label: 'Draft room', icon: 'room' },
  { id: 'draftboard', label: 'Board', icon: 'draft' },
  { id: 'league', label: 'League', icon: 'league', more: true },
  { id: 'trades', label: 'Trades', icon: 'swap', more: true },
];

function DraftHub({ page, setPage, draftLive, isMyTurn }) {
  const tabs = [
    ...(draftLive ? [{ id: 'draftpick', label: isMyTurn ? 'Your pick' : 'Live' }] : []),
    { id: 'draftboard', label: 'Board' },
    { id: 'mockdraft', label: 'Mock' },
    { id: 'queue', label: 'Queue' },
  ];
  return (
    <div className="space-y-5">
      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar md:mx-0 md:px-0">
        <div className="flex w-max gap-1.5">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setPage(t.id)}
              className={cx(
                'h-9 rounded-full px-4 text-sm font-bold transition-colors',
                page === t.id ? 'bg-chalk text-turf-900' : 'bg-white/[0.06] text-muted hover:text-chalk'
              )}
            >
              {t.id === 'draftpick' && <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-red-500 align-middle" />}
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {page === 'draftpick' && <DraftPickPage />}
      {page === 'draftboard' && <DraftBoardPage />}
      {page === 'mockdraft' && <MockDraftPage />}
      {page === 'queue' && <DraftQueuePage />}
    </div>
  );
}

export default function Layout() {
  const { currentUser, logout, trades, teams, keepers, bonusPlayers, draftState, draftOrder, lottery } = useStore();
  const isCommissioner = !!currentUser?.isCommissioner;
  const draftLive = !!draftState?.isActive;
  const [active, setActive] = useState(isCommissioner ? 'commissioner' : 'team');
  const [draftPage, setDraftPage] = useState(draftLive ? 'draftpick' : 'draftboard');
  const [moreOpen, setMoreOpen] = useState(false);

  // Jump managers to the live pick screen the moment the draft goes live,
  // and off it once the draft ends.
  useEffect(() => {
    if (draftLive) setDraftPage('draftpick');
    else setDraftPage(p => (p === 'draftpick' ? 'draftboard' : p));
  }, [draftLive]);

  const onTheClockRoster = useMemo(() => {
    if (!draftLive) return null;
    const proj = projectDraftOrder(draftOrder, draftState?.picks || [], keepers, teams, bonusPlayers);
    return proj.find(s => s.status === 'pending')?.currentRosterId ?? null;
  }, [draftLive, draftOrder, draftState?.picks, keepers, teams, bonusPlayers]);
  const isMyTurn = draftLive && onTheClockRoster === currentUser?.rosterId;

  const myTeam = !isCommissioner ? teams.find(t => t.rosterId === currentUser?.rosterId) : null;
  const pendingForMe = trades.filter(t => t.toRosterId === currentUser?.rosterId && t.status === 'pending').length;
  const pendingAll = trades.filter(t => t.status === 'pending').length;
  const lotteryLive = lottery?.participants?.length > 0 && !lottery?.applied;

  const nav = isCommissioner ? COMMISH_NAV : MANAGER_NAV;
  const primary = nav.filter(n => !n.more);
  const overflow = nav.filter(n => n.more);

  const badgeFor = (id) => (id === 'trades' ? (isCommissioner ? pendingAll : pendingForMe) : 0);
  const dotFor = (id) => {
    if ((id === 'draft' || id === 'draftroom') && draftLive) return isMyTurn ? 'gold' : 'red';
    if (id === 'lottery' && lotteryLive) return 'red';
    return null;
  };

  const go = (id) => {
    setActive(id);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  };

  const renderPage = () => {
    switch (active) {
      case 'team': return <MyTeamPage onNavigate={go} />;
      case 'keepers': return <KeepersPage />;
      case 'trades': return <TradePage />;
      case 'league': return <LeaguePage />;
      case 'commissioner': return <CommissionerPage onNavigate={go} />;
      case 'draftboard': return <DraftBoardPage />;
      case 'draftroom': return <DraftRoomPage />;
      case 'lottery': return <LotteryPage />;
      case 'draft': return <DraftHub page={draftPage} setPage={setDraftPage} draftLive={draftLive} isMyTurn={isMyTurn} />;
      default: return <MyTeamPage onNavigate={go} />;
    }
  };

  const moreActive = overflow.some(n => n.id === active);

  return (
    <div className="min-h-screen md:flex">
      {/* ---------- Desktop sidebar ---------- */}
      <aside className="hidden border-r border-white/[0.06] bg-turf-900/80 yard-hashes md:block md:w-64 md:shrink-0">
        <div className="sticky top-0 flex h-screen flex-col">
          <div className="px-5 pb-5 pt-6">
            <div className="font-display text-[2.1rem] font-extrabold leading-[0.85] text-gold">{LEAGUE_NAME}</div>
            <div className="mt-2 text-sm text-muted"><span className="font-display text-xl font-bold text-chalk">{SEASON}</span> offseason</div>
          </div>
          <div className="mx-3 mb-3 flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5">
            {isCommissioner ? (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gold/15 text-gold"><Icon name="crown" className="h-5 w-5" /></div>
            ) : (
              <TeamAvatar team={myTeam} size={36} />
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-chalk">{isCommissioner ? 'Commissioner' : myTeam?.teamName}</div>
              {!isCommissioner && <div className="truncate text-xs text-dim">{myTeam?.displayName}</div>}
            </div>
          </div>
          <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
            {nav.map(item => {
              const isActive = active === item.id;
              const badge = badgeFor(item.id);
              const dot = dotFor(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => go(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cx(
                    'flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors',
                    isActive ? 'bg-gold/[0.12] text-gold' : 'text-muted hover:bg-white/[0.04] hover:text-chalk'
                  )}
                >
                  <Icon name={item.icon} className="h-5 w-5" />
                  <span className="flex-1 text-left">{item.id === 'draft' && isMyTurn ? 'Your pick' : item.label}</span>
                  {dot && <span className={cx('h-2.5 w-2.5 animate-pulse rounded-full', dot === 'gold' ? 'bg-gold' : 'bg-red-500')} />}
                  {badge > 0 && <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-gold px-1 text-[11px] font-bold text-turf-900">{badge}</span>}
                </button>
              );
            })}
          </nav>
          <div className="p-3">
            <button onClick={logout} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-dim hover:bg-white/[0.04] hover:text-chalk">
              <Icon name="exit" className="h-5 w-5" /> Switch team
            </button>
          </div>
        </div>
      </aside>

      {/* ---------- Mobile top bar ---------- */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-turf-900/85 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-md md:hidden">
        <div className="min-w-0">
          <div className="font-display text-lg font-extrabold leading-none text-gold">{LEAGUE_NAME}</div>
          <div className="text-[11px] font-semibold text-dim">{SEASON} offseason</div>
        </div>
        <button onClick={() => setMoreOpen(true)} className="flex items-center gap-2 rounded-full bg-white/[0.05] py-1 pl-1 pr-3" aria-label="Account and more">
          {isCommissioner ? (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold/15 text-gold"><Icon name="crown" className="h-4 w-4" /></span>
          ) : (
            <TeamAvatar team={myTeam} size={32} />
          )}
          <span className="max-w-[8rem] truncate text-xs font-semibold text-chalk">{isCommissioner ? 'Commish' : myTeam?.displayName}</span>
        </button>
      </header>

      {/* ---------- Page ---------- */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-5xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 md:px-8 md:pb-12 md:pt-8">
          {renderPage()}
        </div>
      </main>

      {/* ---------- Mobile bottom tabs ---------- */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-turf-900/95 pb-[max(env(safe-area-inset-bottom),0.375rem)] backdrop-blur-md md:hidden" aria-label="Main">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[...primary, { id: '__more', label: 'More', icon: 'more' }].map(item => {
            const isMore = item.id === '__more';
            const isActive = isMore ? moreActive || moreOpen : active === item.id;
            const badge = isMore ? overflow.reduce((n, o) => n + badgeFor(o.id), 0) : badgeFor(item.id);
            const dot = isMore ? overflow.map(o => dotFor(o.id)).find(Boolean) : dotFor(item.id);
            return (
              <button
                key={item.id}
                onClick={() => (isMore ? setMoreOpen(true) : go(item.id))}
                aria-current={isActive && !isMore ? 'page' : undefined}
                className={cx('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold', isActive ? 'text-gold' : 'text-dim')}
              >
                {isActive && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-gold" />}
                <span className="relative">
                  <Icon name={item.icon} />
                  {badge > 0 && <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-turf-900">{badge}</span>}
                  {!badge && dot && <span className={cx('absolute -right-1 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full ring-2 ring-turf-900', dot === 'gold' ? 'bg-gold' : 'bg-red-500')} />}
                </span>
                {item.id === 'draft' && isMyTurn ? 'Your pick' : item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="px-3 pb-4">
          <div className="mb-2 flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-3">
            {isCommissioner ? (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gold/15 text-gold"><Icon name="crown" /></span>
            ) : (
              <TeamAvatar team={myTeam} size={44} />
            )}
            <div className="min-w-0">
              <div className="truncate font-semibold text-chalk">{isCommissioner ? 'Commissioner' : myTeam?.teamName}</div>
              <div className="truncate text-xs text-dim">{isCommissioner ? LEAGUE_NAME : myTeam?.displayName}</div>
            </div>
          </div>
          {overflow.map(item => (
            <button key={item.id} onClick={() => go(item.id)} className={cx('flex h-14 w-full items-center gap-4 rounded-xl px-3 text-base font-semibold', active === item.id ? 'text-gold' : 'text-chalk hover:bg-white/[0.04]')}>
              <Icon name={item.icon} className="h-6 w-6 text-muted" />
              <span className="flex-1 text-left">{item.label}</span>
              {dotFor(item.id) && <span className="rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">Live</span>}
              {badgeFor(item.id) > 0 && <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-turf-900">{badgeFor(item.id)}</span>}
            </button>
          ))}
          <button onClick={() => { setMoreOpen(false); logout(); }} className="flex h-14 w-full items-center gap-4 rounded-xl px-3 text-base font-semibold text-muted hover:bg-white/[0.04]">
            <Icon name="exit" className="h-6 w-6" />
            Switch team
          </button>
        </div>
      </Sheet>

      <Toaster />
    </div>
  );
}
