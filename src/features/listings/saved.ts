/**
 * Kısa listem: the listings the user saved, one list shared by Keşfet, the
 * listing screen, similar homes and the comparison report, kept on this
 * device so it survives a reload or a restart.
 *
 * Only a small record is kept: enough to show the listing, compare it and
 * find it again at its source (source, listing id, link, title, asking price,
 * the stated facts a comparison needs, and when it was read). No copy of the
 * listing's text or photos is stored, in line with the storage limits listing
 * licences usually set; the comparison reads the listing again when it can.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '@/lib/storage';

import type { BuyerCommission, Listing, ListingSourceKind, ParkingInfo } from './types';

export interface SavedListing {
  readonly listingId: string;
  readonly sourceName: string;
  readonly kind: ListingSourceKind;
  readonly url?: string;
  readonly title: string;
  readonly neighborhood?: string;
  /** As the listing stated it; absent when it states none. */
  readonly price?: string;
  readonly currency?: string;
  readonly retrievedAt: string;
  readonly savedAt: string;
  /** The facts a comparison needs, as stated when saved (absent in records saved before they were kept). */
  readonly externalId?: string;
  readonly market?: string;
  /** Where the home is, as the source states it (absent in records saved before places were kept). */
  readonly city?: string;
  readonly country?: string;
  readonly areaSqm?: string;
  readonly bedrooms?: number;
  readonly floor?: number;
  readonly totalFloors?: number;
  readonly building?: string;
  readonly parking?: ParkingInfo;
  readonly buyerCommission?: BuyerCommission;
  /** The source's copy date, for a fixed example copy. */
  readonly copiedOn?: string;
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
    externalId: l.externalId,
    market: l.market,
    city: l.city,
    country: l.country,
    areaSqm: l.areaSqm,
    bedrooms: l.bedrooms,
    floor: l.floor,
    totalFloors: l.totalFloors,
    building: l.building,
    parking: l.parking,
    buyerCommission: l.buyerCommission,
    copiedOn: l.source.fixedCopy?.copiedOn,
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
    {
      name: 'propora.saved-listings',
      storage: persistStorage,
      // Version 2 adds the comparison facts; older records keep working without them.
      // Version 3 keeps the city and country. Every earlier record was in Sofia, the only market then.
      version: 3,
      partialize: (s) => ({ items: s.items }),
      migrate: (persisted, version) => {
        const saved = persisted as { items?: SavedListing[] } | undefined;
        const items = saved?.items ?? [];
        if (version >= 3) return { items };
        return { items: items.map((x) => (x.city || x.market !== 'sofia' ? x : { ...x, city: 'Sofia', country: 'BG' })) };
      },
    },
  ),
);
