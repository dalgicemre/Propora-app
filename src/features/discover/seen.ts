/**
 * Homes the user has already been shown: on Discover's list, among similar
 * homes, in an earlier "Başka evler göster" batch, or opened. "Başka evler
 * göster" leaves these out, so it only ever brings homes not seen before.
 *
 * Kept on the device across app starts (a returning user is not shown the
 * same "new" homes again), capped to the most recent ids.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Listing } from '@/features/listings/types';
import { persistStorage } from '@/lib/storage';

const LIMIT = 2000;

interface SeenState {
  readonly ids: readonly string[];
  markSeen(ids: readonly string[]): void;
  reset(): void;
}

export const useSeenListings = create<SeenState>()(
  persist(
    (set) => ({
      ids: [],
      markSeen: (ids) =>
        set((s) => {
          const known = new Set(s.ids);
          const fresh = ids.filter((id) => !known.has(id));
          return fresh.length ? { ids: [...s.ids, ...fresh].slice(-LIMIT) } : s;
        }),
      reset: () => set({ ids: [] }),
    }),
    { name: 'propora.seen', storage: persistStorage, version: 1 },
  ),
);

/** A home counts as seen when it, or another agency's listing of it, was shown. */
export function isSeen(l: Listing, seen: ReadonlySet<string>): boolean {
  return seen.has(l.id) || (l.alsoListedAt ?? []).some((c) => seen.has(c.id));
}

/** The next homes of a search the user has not been shown, in the search's order. */
export function unseenBatch(results: readonly Listing[], seen: ReadonlySet<string>, size: number): Listing[] {
  return results.filter((l) => !isSeen(l, seen)).slice(0, size);
}

/** Ids to record for a listing shown: its own and its copies at other agencies. */
export function seenIdsOf(listings: readonly Listing[]): string[] {
  return listings.flatMap((l) => [l.id, ...(l.alsoListedAt ?? []).map((c) => c.id)]);
}
