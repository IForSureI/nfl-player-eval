import type { Board } from '../api/types';

/** A move request: target tier and 1-based position inside it. */
export interface MoveTarget {
  tierId: number;
  tierRank: number;
}

const tierSize = (board: Board, tierId: number) => board.entries.filter((e) => e.tierId === tierId).length;
const tiersInOrder = (board: Board) => [...board.tiers].sort((a, b) => a.sortOrder - b.sortOrder);

/** Dropping an entry on another entry takes that entry's slot. Null when nothing would change. */
export function dropOnEntry(board: Board, draggedId: number, targetId: number): MoveTarget | null {
  if (draggedId === targetId) return null;
  const target = board.entries.find((e) => e.entryId === targetId);
  return target ? { tierId: target.tierId, tierRank: target.tierRank } : null;
}

/** Dropping on a tier (its header or empty space) appends to the end of that tier. */
export function dropOnTier(board: Board, draggedId: number, tierId: number): MoveTarget | null {
  const dragged = board.entries.find((e) => e.entryId === draggedId);
  if (!dragged) return null;
  const size = tierSize(board, tierId);
  if (dragged.tierId === tierId && dragged.tierRank === size) return null;
  return { tierId, tierRank: dragged.tierId === tierId ? size : size + 1 };
}

/** Keyboard move by one slot. Crosses into the neighbouring tier at the edges. */
export function step(board: Board, entryId: number, direction: -1 | 1): MoveTarget | null {
  const entry = board.entries.find((e) => e.entryId === entryId);
  if (!entry) return null;
  const tiers = tiersInOrder(board);
  const i = tiers.findIndex((t) => t.tierId === entry.tierId);
  if (direction === -1) {
    if (entry.tierRank > 1) return { tierId: entry.tierId, tierRank: entry.tierRank - 1 };
    const prev = tiers[i - 1];
    return prev ? { tierId: prev.tierId, tierRank: tierSize(board, prev.tierId) + 1 } : null;
  }
  if (entry.tierRank < tierSize(board, entry.tierId)) return { tierId: entry.tierId, tierRank: entry.tierRank + 1 };
  const next = tiers[i + 1];
  return next ? { tierId: next.tierId, tierRank: 1 } : null;
}
