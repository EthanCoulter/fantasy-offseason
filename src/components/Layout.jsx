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
import { Sheet, Toaster, ConfirmHost, TeamAvatar, cx } from './ui';
import { DraftAutopilot } from '../hooks/useDraftClock';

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

// League monogram: "$" in a slanted money-green tile.
function LeagueMark({ small }) {
  return (
    <span className={cx('flex shrink-0 -skew-x-6 items-center justify-center rounded-[10px] bg-cash font-display font-black italic text-ink-950', small ? 'h-8 w-8 text-[18px]' : 'h-10 w-10 text-[22px]')} aria-hidden>
      <span className="skew-x-6">$</span>
    </span>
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
    <div className="space-y-4">
      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar md:mx-0 md:px-0">
        <div className="flex w-max gap-1.5">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setPage(t.id)}
              className={cx(
                'press h-9 rounded-full px-4 text-[13px] font-bold',
                page === t.id ? 'bg-chalk text-ink-950' : 'bg-ink-700 text-muted hover:text-chalk'
              )}
            >
              {t.id === 'draftpick' && <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-signal align-middle" />}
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
    if ((id === 'draft' || id === 'draftroom') && draftLive) return isMyTurn ? 'cash' : 'signal';
    if (id === 'lottery' && lotteryLive) return 'signal';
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

  // Broadcast-style "live" bug in the top bar while something is happening.
  const liveBug = draftLive
    ? { label: isMyTurn ? 'You’re on the clock' : 'Live draft', to: isCommissioner ? 'draftroom' : 'draft', mine: isMyTurn }
    : lotteryLive ? { label: 'Lottery live', to: 'lottery' } : null;

  const Dot = ({ tone, className }) => (
    <span className={cx('h-2 w-2 animate-pulse rounded-full', tone === 'cash' ? 'bg-cash' : 'bg-signal', className)} />
  );

  return (
    <div className="min-h-[100dvh] md:flex">
      {/* ---------- Desktop sidebar ---------- */}
      <aside className="hidden border-r border-line bg-ink-950 md:block md:w-64 md:shrink-0">
        <div className="sticky top-0 flex h-screen flex-col">
          <div className="flex items-center gap-3 px-5 pb-6 pt-6">
            <LeagueMark />
            <div className="min-w-0">
              <div className="font-display text-[15px] font-extrabold leading-tight text-chalk">{LEAGUE_NAME}</div>
              <div className="text-xs text-dim">{SEASON} offseason</div>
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
                    'relative flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-semibold transition-colors',
                    isActive ? 'bg-ink-800 text-chalk' : 'text-muted hover:bg-ink-850 hover:text-chalk'
                  )}
                >
                  {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-cash" />}
                  <Icon name={item.icon} className={cx('h-5 w-5', isActive && 'text-cash')} />
                  <span className="flex-1 text-left">{item.id === 'draft' && isMyTurn ? 'Your pick' : item.label}</span>
                  {dot && <Dot tone={dot} />}
                  {badge > 0 && <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-cash px-1 text-[11px] font-bold text-ink-950">{badge}</span>}
                </button>
              );
            })}
          </nav>
          <div className="border-t border-line p-3">
            <div className="flex items-center gap-3 rounded-xl px-2 py-2">
              {isCommissioner ? (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cash/15 text-cash"><Icon name="crown" className="h-5 w-5" /></div>
              ) : (
                <TeamAvatar team={myTeam} size={36} />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-chalk">{isCommissioner ? 'Commissioner' : myTeam?.teamName}</div>
                <button onClick={logout} className="text-xs font-medium text-dim hover:text-chalk">Switch team</button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ---------- Mobile top bar ---------- */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-line bg-ink-900 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <LeagueMark small />
          {liveBug ? (
            <button
              onClick={() => go(liveBug.to)}
              className={cx('press flex h-10 items-center gap-2 rounded-full pl-3 pr-4 text-[13px] font-bold', liveBug.mine ? 'bg-cash text-ink-950' : 'bg-signal text-chalk')}
            >
              <span className={cx('h-2 w-2 animate-pulse rounded-full', liveBug.mine ? 'bg-ink-950' : 'bg-white')} />
              {liveBug.label}
            </button>
          ) : (
            <div className="min-w-0">
              <div className="truncate text-[14px] font-bold leading-tight text-chalk">{LEAGUE_NAME}</div>
              <div className="text-[11px] font-medium text-dim">{SEASON} offseason</div>
            </div>
          )}
        </div>
        <button onClick={() => setMoreOpen(true)} className="press -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full" aria-label="Account and more">
          {isCommissioner ? (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cash/15 text-cash"><Icon name="crown" className="h-5 w-5" /></span>
          ) : (
            <TeamAvatar team={myTeam} size={40} />
          )}
        </button>
      </header>

      {/* ---------- Page ---------- */}
      <main className="min-w-0 flex-1">
        <div className={cx('mx-auto px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-3 md:px-8 md:pb-12 md:pt-8', (active === 'draftboard' || (active === 'draft' && draftPage === 'draftboard')) ? 'max-w-[1700px]' : 'max-w-5xl')}>
          {renderPage()}
        </div>
      </main>

      {/* ---------- Mobile floating tab bar ---------- */}
      <nav
        className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),0.75rem)] z-40 rounded-[26px] border border-line bg-ink-800/85 shadow-float backdrop-blur-xl md:hidden"
        aria-label="Main"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 px-1.5">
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
                className={cx('press relative flex h-[62px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold', isActive ? 'text-chalk' : 'text-dim')}
              >
                <span className={cx('relative flex h-8 w-14 items-center justify-center rounded-full transition-colors', isActive && 'bg-cash/15 text-cash')}>
                  <Icon name={item.icon} className="h-[22px] w-[22px]" />
                  {badge > 0 && <span className="absolute -top-1 right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cash px-1 text-[10px] font-bold text-ink-950 ring-2 ring-ink-800">{badge}</span>}
                  {!badge && dot && <Dot tone={dot} className="absolute right-3 top-0.5 ring-2 ring-ink-800" />}
                </span>
                {item.id === 'draft' && isMyTurn ? 'Your pick' : item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="space-y-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3 rounded-2xl bg-ink-700 px-3.5 py-3">
            {isCommissioner ? (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-cash/15 text-cash"><Icon name="crown" /></span>
            ) : (
              <TeamAvatar team={myTeam} size={44} />
            )}
            <div className="min-w-0">
              <div className="truncate font-semibold text-chalk">{isCommissioner ? 'Commissioner' : myTeam?.teamName}</div>
              <div className="truncate text-xs text-muted">{isCommissioner ? LEAGUE_NAME : myTeam?.displayName}</div>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl bg-ink-700">
            {overflow.map((item, i) => (
              <button key={item.id} onClick={() => go(item.id)} className={cx('flex h-14 w-full items-center gap-3.5 px-4 text-[15px] font-semibold active:bg-ink-600', i > 0 && 'border-t border-line', active === item.id ? 'text-cash' : 'text-chalk')}>
                <Icon name={item.icon} className="h-[22px] w-[22px] text-muted" />
                <span className="flex-1 text-left">{item.label}</span>
                {dotFor(item.id) && <span className="rounded-full bg-signal px-2 py-0.5 text-[11px] font-bold text-chalk">Live</span>}
                {badgeFor(item.id) > 0 && <span className="rounded-full bg-cash px-2 py-0.5 text-[11px] font-bold text-ink-950">{badgeFor(item.id)}</span>}
                <svg viewBox="0 0 20 20" className="h-4 w-4 text-dim" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m8 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ))}
          </div>
          <button onClick={() => { setMoreOpen(false); logout(); }} className="flex h-14 w-full items-center gap-3.5 rounded-2xl bg-ink-700 px-4 text-[15px] font-semibold text-signal-light active:bg-ink-600">
            <Icon name="exit" className="h-[22px] w-[22px]" />
            Switch team
          </button>
        </div>
      </Sheet>

      <Toaster />
      {isCommissioner && <DraftAutopilot />}
      <ConfirmHost />
    </div>
  );
}
