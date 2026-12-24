import React, { useState, useMemo } from 'react';
import useStore, { validateTrade, calculateSlotImpact, isPickUsed, YEARS } from '../store';
import { isTrialDraft, acceptNote } from '../utils/trialTrades';
import { Page, Card, Button, Badge, Notice, Segmented, Sheet, PosChip, PlayerAvatar, TeamAvatar, EmptyState, toast, cx, ask } from '../components/ui';

const pickName = p => (p.position ? `${p.year} ${p.round}.${String(p.position).padStart(2, '0')}` : `${p.year} Round ${p.round}`);

export function AssetChip({ asset, onRemove, tone }) {
  const isPick = asset.type === 'pick';
  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-[13px] font-semibold',
        isPick ? 'border-sky/30 bg-sky/10 text-sky' : 'border-line bg-ink-700 text-chalk',
        tone === 'get' && !isPick && 'border-emerald-400/25',
        tone === 'give' && !isPick && 'border-signal/25'
      )}
    >
      {isPick ? (
        <span className="flex h-6 items-center rounded-full bg-sky/20 px-1.5 text-[10px] font-extrabold">Pick</span>
      ) : (
        <PlayerAvatar playerId={asset.id} name={asset.name} size={24} />
      )}
      <span className="truncate">{isPick ? asset.label || pickName(asset) : asset.name}</span>
      {!isPick && <span className="text-[11px] text-muted">{asset.position}</span>}
      {onRemove && (
        <button onClick={onRemove} aria-label={`Remove ${isPick ? asset.label : asset.name}`} className="-mr-1 ml-0.5 flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-chalk">
          ×
        </button>
      )}
    </span>
  );
}

function AssetPicker({ open, onClose, title, assets, selected, onToggle }) {
  const teams = useStore(st => st.teams);
  const teamName = id => teams.find(t => t.rosterId === id)?.teamName;
  const [kind, setKind] = useState('players');
  const players = assets.filter(a => a.type === 'player');
  const picks = assets.filter(a => a.type === 'pick');
  const list = kind === 'players' ? players : picks;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={<Button variant="primary" block onClick={onClose}>Done{selected.length ? ` · ${selected.length} selected` : ''}</Button>}
    >
      <div className="px-4 pb-2">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[{ value: 'players', label: `Keepers (${players.length})` }, { value: 'picks', label: `Picks (${picks.length})` }]}
        />
      </div>
      {list.length === 0 ? (
        <EmptyState title={kind === 'players' ? 'No keepers to trade' : 'No picks to trade'}>
          {kind === 'players' ? 'Only players set as keepers can be traded.' : null}
        </EmptyState>
      ) : (
        <div className="divide-y divide-line pb-2">
          {list.map(asset => {
            const on = selected.some(s => s.id === asset.id);
            const isPick = asset.type === 'pick';
            return (
              <button key={asset.id} onClick={() => onToggle(asset)} aria-pressed={on} className={cx('flex min-h-[58px] w-full items-center gap-3 px-4 py-2 text-left active:bg-ink-600', on && 'bg-cash/[0.08]')}>
                {isPick ? (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky/15 font-display text-lg font-extrabold text-sky">R{asset.round}</span>
                ) : (
                  <PlayerAvatar playerId={asset.id} name={asset.name} size={40} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold text-chalk">{isPick ? pickName(asset) : asset.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    {isPick ? <span className={cx(asset.originalRosterId !== asset.currentRosterId && 'text-signal')}>{asset.originalRosterId !== asset.currentRosterId ? `Originally ${teamName(asset.originalRosterId) || 'another team'}` : 'Own pick'}</span> : <><PosChip pos={asset.position} className="h-5 min-w-[2rem] text-[10px]" />{asset.nflTeam || 'FA'}</>}
                  </div>
                </div>
                <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black', on ? 'border-cash bg-cash text-ink-900' : 'border-white/20 text-transparent')}>✓</span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

export function TradeCard({ trade, teams, myRosterId, onAction, onCounter, isCommish }) {
  const fromTeam = teams.find(t => t.rosterId === trade.fromRosterId);
  const toTeam = teams.find(t => t.rosterId === trade.toRosterId);
  const incoming = trade.toRosterId === myRosterId && trade.status === 'pending';
  const outgoing = trade.fromRosterId === myRosterId && trade.status === 'pending';
  const tones = { pending: 'gold', accepted: 'sky', rejected: 'red', cancelled: 'neutral' };
  const impact = side => {
    const s = side === 'from' ? trade.fromSlotImpact : trade.toSlotImpact;
    if (!s) return null;
    const parts = [];
    if (s.offenseBurned > 0) parts.push(`−${s.offenseBurned} offense slot${s.offenseBurned > 1 ? 's' : ''}`);
    if (s.defenseBurned > 0) parts.push(`−${s.defenseBurned} defense slot`);
    return parts.length ? parts.join(', ') : null;
  };

  return (
    <Card className={cx('p-4', incoming && 'ring-1 ring-cash/40')}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Badge tone={tones[trade.status]}>{incoming ? 'Offer for you' : trade.trial ? 'trial trade' : trade.status}</Badge>
        <span className="text-xs text-dim">{new Date(trade.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
      </div>
      <div className="space-y-3">
        {[{ team: fromTeam, assets: trade.fromAssets, side: 'from' }, { team: toTeam, assets: trade.toAssets, side: 'to' }].map(({ team, assets, side }) => (
          <div key={side}>
            <div className="mb-1.5 flex items-center gap-2">
              <TeamAvatar team={team} size={22} />
              <span className="truncate text-sm font-semibold text-chalk">{team?.teamName} sends</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {assets.map(a => <AssetChip key={a.id} asset={a} />)}
            </div>
            {impact(side) && <div className="mt-1 text-xs font-semibold text-signal">{impact(side)}</div>}
          </div>
        ))}
      </div>
      {(incoming || outgoing || (isCommish && trade.status === 'pending')) && (
        <div className="mt-4 flex gap-2 border-t border-line pt-3">
          {incoming && <Button variant="primary" className="flex-1" onClick={() => onAction(trade, 'accepted')}>Accept</Button>}
          {incoming && onCounter && <Button variant="secondary" className="flex-1" onClick={() => onCounter(trade)}>Counter</Button>}
          {incoming && <Button variant="danger" className="flex-1" onClick={() => onAction(trade, 'rejected')}>Decline</Button>}
          {outgoing && <Button variant="secondary" className="flex-1" onClick={() => onAction(trade, 'cancelled')}>Withdraw offer</Button>}
          {isCommish && trade.status === 'pending' && (
            <>
              <Button variant="primary" className="flex-1" onClick={() => onAction(trade, 'accepted')}>Force accept</Button>
              <Button variant="danger" className="flex-1" onClick={() => onAction(trade, 'rejected')}>Reject</Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

// The "new offer" flow. Used on the Trades tab and inside the live draft
// screen (inSheet), so managers can deal without leaving their pick.
// `counterTo` starts from an offer you received instead of a blank one.
export function TradeBuilder({ onSent, inSheet, counterTo }) {
  const { currentUser, teams, proposeTrade, counterTrade, getAssets, draftState } = useStore();
  const myRosterId = currentUser?.rosterId;

  const tradable = assets => [
    ...(assets.players || []),
    ...(assets.picks || []).filter(p => !isPickUsed(p, draftState)),
  ];
  // Anything in the original offer that has since moved or been used drops out.
  const stillThere = (offered, rosterId) => tradable(getAssets(rosterId)).filter(a => offered.some(o => o.id === a.id));
  const [targetTeamId, setTargetTeamId] = useState(counterTo?.fromRosterId ?? null);
  const [mySelected, setMySelected] = useState(() => (counterTo ? stillThere(counterTo.toAssets, myRosterId) : []));
  const [theirSelected, setTheirSelected] = useState(() => (counterTo ? stillThere(counterTo.fromAssets, counterTo.fromRosterId) : []));
  const [picker, setPicker] = useState(null); // 'give' | 'get'
  const [errors, setErrors] = useState(null);
  const [sending, setSending] = useState(false);

  const myAssets = tradable(getAssets(myRosterId));
  const theirAssets = targetTeamId ? tradable(getAssets(targetTeamId)) : [];
  const targetTeam = teams.find(t => t.rosterId === targetTeamId);
  const myTeam = teams.find(t => t.rosterId === myRosterId);

  const toggle = setter => asset => {
    setter(prev => (prev.some(a => a.id === asset.id) ? prev.filter(a => a.id !== asset.id) : [...prev, asset]));
    setErrors(null);
  };

  const validation = useMemo(() => {
    if (mySelected.length === 0 && theirSelected.length === 0) return null;
    return validateTrade(mySelected, theirSelected);
  }, [mySelected, theirSelected]);

  const myImpact = useMemo(() => calculateSlotImpact(mySelected, theirSelected, myTeam), [mySelected, theirSelected, myTeam]);
  const theirImpact = useMemo(() => calculateSlotImpact(theirSelected, mySelected, targetTeam), [mySelected, theirSelected, targetTeam]);

  const handlePropose = async () => {
    setSending(true);
    const result = counterTo
      ? await counterTrade(counterTo.id, mySelected, theirSelected)
      : await proposeTrade(myRosterId, targetTeamId, mySelected, theirSelected);
    setSending(false);
    if (result?.success) {
      toast(`${counterTo ? 'Counter' : 'Offer'} sent to ${targetTeam?.teamName}`);
      setMySelected([]); setTheirSelected([]); setTargetTeamId(null); setErrors(null);
      onSent?.();
    } else {
      setErrors(result?.errors || ['Couldn’t send the offer.']);
    }
  };

  const otherTeams = teams.filter(t => t.rosterId !== myRosterId);
  const canSend = targetTeamId && mySelected.length > 0 && theirSelected.length > 0 && validation?.valid && !sending;
  const burnedText = imp => {
    const parts = [];
    if (imp.offenseBurned > 0) parts.push(`${imp.offenseBurned} offense`);
    if (imp.defenseBurned > 0) parts.push(`${imp.defenseBurned} defense`);
    return parts.join(' + ');
  };

  return (
        <div className="space-y-4">
          {isTrialDraft(draftState) && (
            <Notice tone="sky" title="Trial draft">Trades made now are practice. They’re undone when the trial is reset.</Notice>
          )}
          {/* Team picker */}
          {!counterTo && <div>
            <div className="mb-2 text-sm font-bold text-chalk">Trade with</div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar">
              {otherTeams.map(t => {
                const on = t.rosterId === targetTeamId;
                return (
                  <button
                    key={t.rosterId}
                    onClick={() => { setTargetTeamId(on ? null : t.rosterId); setTheirSelected([]); setErrors(null); }}
                    className={cx('flex w-[4.75rem] shrink-0 flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 transition-colors', on ? 'border-cash bg-cash/10' : 'border-line bg-ink-750')}
                  >
                    <TeamAvatar team={t} size={40} />
                    <span className={cx('w-full truncate text-center text-[11px] font-semibold', on ? 'text-cash' : 'text-muted')}>{t.displayName}</span>
                  </button>
                );
              })}
            </div>
          </div>}

          {/* Give / get */}
          {[
            { key: 'give', title: 'You give', team: myTeam, sel: mySelected, set: setMySelected, assets: myAssets, impact: myImpact },
            { key: 'get', title: 'You get', team: targetTeam, sel: theirSelected, set: setTheirSelected, assets: theirAssets, impact: theirImpact },
          ].map(side => (
            <Card key={side.key} className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', side.key === 'give' ? 'bg-red-400' : 'bg-emerald-400')} />
                    <h2 className="whitespace-nowrap font-display text-xl font-bold leading-none text-chalk">{side.title}</h2>
                  </div>
                  {side.key === 'get' && targetTeam && <div className="mt-1 truncate pl-[18px] text-xs text-muted">from {targetTeam.teamName}</div>}
                </div>
                <Button size="sm" variant="secondary" disabled={side.key === 'get' && !targetTeamId} onClick={() => setPicker(side.key)}>
                  + Add
                </Button>
              </div>
              {side.sel.length === 0 ? (
                <button
                  onClick={() => (side.key === 'get' && !targetTeamId ? null : setPicker(side.key))}
                  className="w-full rounded-xl border border-dashed border-line py-5 text-sm text-dim"
                >
                  {side.key === 'get' && !targetTeamId ? 'Pick a team above first' : 'Tap to add players or picks'}
                </button>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {side.sel.map(a => <AssetChip key={a.id} asset={a} tone={side.key} onRemove={() => toggle(side.set)(a)} />)}
                </div>
              )}
              {burnedText(side.impact) && (
                <div className="mt-3 text-xs font-semibold text-signal">
                  {side.key === 'give' ? 'You' : targetTeam?.teamName} lose{side.key === 'give' ? '' : 's'} {burnedText(side.impact)} keeper slot{(side.impact.offenseBurned + side.impact.defenseBurned) > 1 ? 's' : ''}.
                </div>
              )}
            </Card>
          ))}

          {validation && !validation.valid && (
            <Notice tone="red" title="Not a legal trade yet">
              <ul className="mt-1 space-y-0.5">{validation.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </Notice>
          )}
          {errors && (
            <Notice tone="red" title="Offer not sent">
              <ul className="mt-1 space-y-0.5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </Notice>
          )}

          <details className="rounded-[14px] border border-line bg-ink-800 px-4 py-3 text-sm text-muted">
            <summary className="cursor-pointer font-semibold text-chalk">Trade rules</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Players plus {YEARS[0]} picks must match in count on both sides.</li>
              <li>{YEARS[1]} picks must match year for year.</li>
              <li>Giving a player for a pick costs you that keeper slot. Getting extra players locks them in as bonus keepers.</li>
              <li>Picks already used in the draft can’t be traded.</li>
            </ul>
          </details>

          {/* Send bar */}
          <div className={inSheet ? "pb-2" : "sticky bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+74px)] z-20 md:bottom-4"}>
            <Button variant="primary" size="lg" block disabled={!canSend} onClick={handlePropose} className="shadow-float">
              {canSend ? `Send ${counterTo ? 'counter' : 'offer'} to ${targetTeam?.displayName}` : 'Build a legal trade to send'}
            </Button>
          </div>

          <AssetPicker
            open={picker === 'give'}
            onClose={() => setPicker(null)}
            title="You give"
            assets={myAssets}
            selected={mySelected}
            onToggle={toggle(setMySelected)}
          />
          <AssetPicker
            open={picker === 'get'}
            onClose={() => setPicker(null)}
            title={`From ${targetTeam?.teamName || ''}`}
            assets={theirAssets}
            selected={theirSelected}
            onToggle={toggle(setTheirSelected)}
          />
        </div>
  );
}

// Change an offer you received and send it back.
export function CounterSheet({ trade, onClose }) {
  const teams = useStore(st => st.teams);
  const from = teams.find(t => t.rosterId === trade?.fromRosterId);
  return (
    <Sheet open={!!trade} onClose={onClose} title={`Counter ${from?.teamName || 'offer'}`} wide>
      <div className="px-4 pb-4">
        <p className="mb-4 text-sm text-muted">Add or remove pieces, then send it back. This replaces their offer.</p>
        {trade && <TradeBuilder key={trade.id} inSheet counterTo={trade} onSent={onClose} />}
      </div>
    </Sheet>
  );
}

export default function TradePage() {
  const { currentUser, teams, trades, updateTradeStatus, draftState } = useStore();
  const isCommish = !!currentUser?.isCommissioner;
  const myRosterId = currentUser?.rosterId;

  const [activeTab, setActiveTab] = useState(isCommish ? 'board' : 'propose');
  const [countering, setCountering] = useState(null);

  const handleAction = async (trade, status) => {
    const verbs = { accepted: 'Accept', rejected: 'Decline', cancelled: 'Withdraw' };
    if (status === 'accepted' && !await ask(`${verbs[status]} this trade?\n\n${acceptNote(draftState)}`, { danger: false })) return;
    const r = await updateTradeStatus(trade.id, status);
    if (r && r.success === false) toast(r.errors?.join(' ') || 'Trade failed', 'red');
    else toast(status === 'accepted' ? 'Trade done' : status === 'rejected' ? 'Trade declined' : 'Offer withdrawn');
  };

  const myTrades = isCommish ? trades : trades.filter(t => t.fromRosterId === myRosterId || t.toRosterId === myRosterId);
  const boardTrades = myTrades
    .filter(t => t.status === 'pending' || (!isCommish && t.status === 'accepted'))
    .sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) || (b.timestamp || 0) - (a.timestamp || 0));
  const historyTrades = trades.filter(t => t.status === 'accepted').sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const incomingCount = trades.filter(t => t.toRosterId === myRosterId && t.status === 'pending').length;
  const pendingCount = trades.filter(t => t.status === 'pending').length;

  const tabs = [
    ...(!isCommish ? [{ value: 'propose', label: 'New offer' }] : []),
    { value: 'board', label: isCommish ? 'Pending' : 'My trades', count: isCommish ? pendingCount : incomingCount },
    { value: 'history', label: 'League' },
  ];

  return (
    <Page title="Trades" subtitle={isCommish ? 'Every offer in the league.' : 'Only keepers and picks can be traded.'}>
      <Segmented options={tabs} value={activeTab} onChange={setActiveTab} />

      {activeTab === 'propose' && (
        <TradeBuilder onSent={() => setActiveTab('board')} />
      )}

      {activeTab === 'board' && (
        <div className="space-y-3">
          {boardTrades.length === 0 ? (
            <Card><EmptyState title={isCommish ? 'No pending offers' : 'No trades yet'}>{isCommish ? null : 'Offers you send or get show up here.'}</EmptyState></Card>
          ) : boardTrades.map(t => <TradeCard key={t.id} trade={t} teams={teams} myRosterId={myRosterId} isCommish={isCommish} onAction={handleAction} onCounter={setCountering} />)}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-3">
          {historyTrades.length === 0 ? (
            <Card><EmptyState title="No trades yet">Completed trades across the league show up here.</EmptyState></Card>
          ) : historyTrades.map(t => <TradeCard key={t.id} trade={t} teams={teams} myRosterId={myRosterId} onAction={handleAction} />)}
        </div>
      )}
      <CounterSheet trade={countering} onClose={() => setCountering(null)} />
    </Page>
  );
}
