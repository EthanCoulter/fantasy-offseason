import React, { useMemo, useState } from 'react';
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

const NAV_MANAGER_BASE = [
  { id: 'team', label: 'My Team', icon: '🏟️' },
  { id: 'keepers', label: 'Keepers', icon: '⭐' },
  { id: 'trades', label: 'Trades', icon: '🔄' },
  { id: 'draftboard', label: 'Draft Board', icon: '📊' },
  { id: 'mockdraft', label: 'Mock Draft', icon: '🎯' },
  { id: 'queue', label: 'Draft Queue', icon: '📜' },
  { id: 'league', label: 'League', icon: '📋' },
];

const NAV_COMMISSIONER = [
  { id: 'commissioner', label: 'Commissioner', icon: '👑' },
  { id: 'draftroom', label: 'Draft Room', icon: '🏈' },
  { id: 'draftboard', label: 'Draft Board', icon: '📊' },
  { id: 'league', label: 'League', icon: '📋' },
  { id: 'trades', label: 'Trades', icon: '🔄' },
];

// Manager draft-pick tab is only surfaced while the draft is live.
const DRAFT_PICK_NAV_ITEM = { id: 'draftpick', label: 'Make Pick', icon: '🏈' };

export default function Layout() {
  const { currentUser, logout, trades, teams, keepers, bonusPlayers, draftState, draftOrder } = useStore();
  const [activePage, setActivePage] = useState(currentUser?.isCommissioner ? 'commissioner' : 'team');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isCommissioner = currentUser?.isCommissioner;
  const draftLive = !!draftState?.isActive;

  // Inject "Make Pick" between Trades and Draft Board while the draft is live.
  const navItems = isCommissioner
    ? NAV_COMMISSIONER
    : draftLive
      ? [...NAV_MANAGER_BASE.slice(0, 3), DRAFT_PICK_NAV_ITEM, ...NAV_MANAGER_BASE.slice(3)]
      : NAV_MANAGER_BASE;

  // On-the-clock badge for the manager pick tab. Has to walk the projection
  // because the live draft auto-skips slots whose owner is at the 17-roster
  // cap — `draftOrder[picks.length]` would point at a skipped slot for any
  // late round when several teams are already full.
  const onTheClockRoster = useMemo(() => {
    if (!draftLive) return null;
    const proj = projectDraftOrder(
      draftOrder, draftState?.picks || [], keepers, teams, bonusPlayers
    );
    return proj.find(s => s.status === 'pending')?.currentRosterId ?? null;
  }, [draftLive, draftOrder, draftState?.picks, keepers, teams, bonusPlayers]);
  const isMyTurn = draftLive && onTheClockRoster === currentUser?.rosterId;

  const myTeam = !isCommissioner ? teams.find(t => t.rosterId === currentUser?.rosterId) : null;
  const pendingForMe = trades.filter(t => t.toRosterId === currentUser?.rosterId && t.status === 'pending').length;
  const pendingAll = trades.filter(t => t.status === 'pending').length;

  const renderPage = () => {
    switch (activePage) {
      case 'team': return <MyTeamPage />;
      case 'keepers': return <KeepersPage />;
      case 'trades': return <TradePage />;
      case 'league': return <LeaguePage />;
      case 'commissioner': return <CommissionerPage />;
      case 'draftboard': return <DraftBoardPage />;
      case 'mockdraft': return <MockDraftPage />;
      case 'draftroom': return <DraftRoomPage />;
      case 'draftpick': return <DraftPickPage />;
      case 'queue': return <DraftQueuePage />;
      default: return <MyTeamPage />;
    }
  };

  return (
    <div className="min-h-screen flex">
      <aside className="hidden md:flex flex-col w-64 bg-[#11231a]/95 border-r border-[#284636] shrink-0 yard-hashes">
        <div className="px-5 pt-6 pb-5 border-b border-[#284636]">
          <div className="text-[#e3a83d] font-display font-extrabold leading-[0.85] text-[2.1rem]">
            {LEAGUE_NAME}
          </div>
          <div className="mt-2 flex items-baseline gap-2 text-[#a3b8ab] text-sm">
            <span className="font-display font-bold text-xl text-[#f3f0e4] leading-none">{SEASON}</span>
            <span>offseason</span>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-[#284636]">
          <div className="flex items-center gap-2.5">
            {myTeam?.avatar ? (
              <img src={myTeam.avatar} alt="" className="w-8 h-8 rounded-lg object-cover border border-[#284636]" />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#183026] border border-[#284636] flex items-center justify-center">
                <span className="text-xs font-bold text-[#e3a83d]">
                  {isCommissioner ? '👑' : myTeam?.displayName?.[0]?.toUpperCase()}
                </span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[#f3f0e4] truncate">
                {isCommissioner ? 'Commissioner' : myTeam?.teamName}
              </div>
              {!isCommissioner && myTeam && (
                <div className="text-xs text-[#6f8a7b] truncate">{myTeam.displayName}</div>
              )}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-0.5">
          {navItems.map(item => {
            const badge = item.id === 'trades'
              ? (isCommissioner ? pendingAll : pendingForMe)
              : 0;
            const showLive = (item.id === 'draftroom' || item.id === 'draftpick') && draftLive;
            const showOnClock = item.id === 'draftpick' && isMyTurn;
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                aria-current={activePage === item.id ? 'page' : undefined}
                className={`relative w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-lg text-[15px] font-semibold transition-colors text-left ${
                  activePage === item.id
                    ? 'bg-[#e3a83d]/10 text-[#f3f0e4] before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-[#e3a83d]'
                    : showOnClock
                      ? 'bg-yellow-400/10 text-yellow-400 border border-yellow-400/30 animate-pulse'
                      : 'text-[#a3b8ab] hover:text-[#f3f0e4] hover:bg-[#183026]'
                }`}
              >
                <span className="flex-1">{item.label}</span>
                {showLive && !showOnClock && (
                  <span className="text-[9px] font-bold text-[#e3a83d] bg-[#e3a83d]/15 px-1.5 py-0.5 rounded-full">
                    LIVE
                  </span>
                )}
                {showOnClock && (
                  <span className="text-[9px] font-bold text-black bg-yellow-400 px-1.5 py-0.5 rounded-full">
                    CLOCK
                  </span>
                )}
                {badge > 0 && (
                  <span className="w-5 h-5 bg-yellow-400 text-black text-[10px] font-bold rounded-full flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-3 py-3 border-t border-[#284636]">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#6f8a7b] hover:text-red-400 hover:bg-red-400/5 transition-all"
          >
            <span>↩</span>
            <span>Switch Team</span>
          </button>
        </div>
      </aside>

      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-[#11231a] border-b border-[#284636] px-4 py-3 flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span className="font-display font-extrabold text-xl text-[#e3a83d] leading-none">{LEAGUE_NAME}</span>
          <span className="font-display font-bold text-base text-[#a3b8ab] leading-none">{SEASON}</span>
        </div>
        <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenuOpen} className="text-[#a3b8ab] text-xl w-10 h-10 -mr-2 flex items-center justify-center">
          {mobileMenuOpen ? '✕' : '☰'}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-[#0c1a13]/90 pt-14" onClick={() => setMobileMenuOpen(false)}>
          <div className="bg-[#11231a] border-b border-[#284636] px-4 py-4 space-y-1" onClick={e => e.stopPropagation()}>
            {navItems.map(item => (
              <button
                key={item.id}
                onClick={() => { setActivePage(item.id); setMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-base font-semibold transition-colors text-left ${
                  activePage === item.id ? 'bg-[#e3a83d]/10 text-[#e3a83d]' : 'text-[#a3b8ab]'
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}
            <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm text-red-400">
              <span>↩</span><span>Switch Team</span>
            </button>
          </div>
        </div>
      )}

      {/* `min-w-0` is load-bearing here: without it, a flex child refuses to
          shrink below its intrinsic content width, which is what causes the
          whole page to overflow horizontally on mobile when one card is
          a pixel too wide. */}
      <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 md:px-8 py-5 md:py-8 mt-14 md:mt-0">
          {renderPage()}
        </div>
      </main>
    </div>
  );
}
