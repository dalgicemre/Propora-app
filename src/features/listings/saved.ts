/**
 * Listings the user saved from a search, kept on this device.
 *
 * Only a small record is kept: enough to show the listing in Saved and to
 * find it again at its source (source, listing id, link, title, asking price
 * and when it was read). No copy of the listing's text or photos is stored,
 * in line with the storage limits listing licences usually set.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '@/lib/storage';

import type { Listing, ListingSourceKind } from './types';

export interface SavedListing {
  readonly listingId: string;
  readonly sourceName: string;
  readonly kind: ListingSourceKind;
  readonly url?: string;
  readonly title: string;
  readonly neighborhood?: string;
  readonly price: string;
  readonly currency: string;
  readonly retrievedAt: string;
  readonly savedAt: string;
}

export function savedRecord(l: Listing, now = new Date()): SavedListing {
  return {
    listingId: l.id,
    sourceName: l.source.name,
    kind: l.source.kind,
    url: l.url,
    title: l.title,
    neighborhood: l.neighborhood,
    price: l.price,
    currency: l.currency,
    retrievedAt: l.retrievedAt,
    savedAt: now.toISOString(),
  };
}

interface SavedListingsState {
  readonly items: readonly SavedListing[];
  /** Saves a listing; saving it again keeps the first record. Returns false when it was already saved. */
  save(l: Listing): boolean;
  remove(listingId: string): void;
  isSaved(listingId: string): boolean;
}

export const useSavedListings = create<SavedListingsState>()(
  persist(
    (set, get) => ({
      items: [],
      save: (l) => {
        if (get().items.some((s) => s.listingId === l.id)) return false;
        set((s) => ({ items: [savedRecord(l), ...s.items] }));
        return true;
      },
      remove: (listingId) => set((s) => ({ items: s.items.filter((x) => x.listingId !== listingId) })),
      isSaved: (listingId) => get().items.some((s) => s.listingId === listingId),
    }),
    { name: 'propora.saved-listings', storage: persistStorage, version: 1, partialize: (s) => ({ items: s.items }) },
  ),
);
