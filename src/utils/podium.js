import { useMemo } from 'react';
import useStore, { SEASON } from '../store';

// Last season's finish comes straight from the commissioner's draft order:
// slot 12 finished 1st, slot 11 finished 2nd, slot 10 finished 3rd. The
// lottery only reshuffles slots 1-4, so the podium never changes with it.
// Honors only appear once every team has a slot (the order is locked in).
export const PODIUM_SEASON = SEASON - 1;

export const PLACE_LABEL = { 1: 'Champion', 2: 'Runner-up', 3: '3rd place' };
export const PLACE_COLOR = { 1: '#ffd36b', 2: '#cfd8e0', 3: '#d9925a' };

export function podiumFrom(teams, draftPositions) {
  const n = teams.length;
  if (!n || !teams.every(t => draftPositions[t.rosterId])) return { ready: false, byRoster: {}, order: [] };
  const byRoster = {};
  const order = [];
  teams.forEach(t => {
    const place = n + 1 - draftPositions[t.rosterId];
    if (place >= 1 && place <= 3) {
      byRoster[t.rosterId] = place;
      order[place - 1] = t.rosterId;
    }
  });
  return { ready: true, byRoster, order };
}

export function usePodium() {
  const teams = useStore(s => s.teams);
  const draftPositions = useStore(s => s.draftPositions);
  return useMemo(() => podiumFrom(teams, draftPositions), [teams, draftPositions]);
}

export function usePlace(rosterId) {
  const { byRoster } = usePodium();
  return rosterId != null ? byRoster[rosterId] || null : null;
}

// Class for a draft-board cell owned by a podium team.
export const PLACE_CELL = { 1: 'podium-cell-1', 2: 'podium-cell-2', 3: 'podium-cell-3' };
