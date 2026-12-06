/**
 * The current search and its matches, as Keşfet shows them, for the screens
 * that work within it: similar homes and other homes. One query per market
 * and mode, shared with Keşfet, so nothing is fetched twice.
 */
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { Linking, Platform } from 'react-native';

import { useAssistantStore } from '@/features/assistant/store';
import { filterListings } from '@/features/listings/filter';
import { usePlaceListings } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import { useListingSearchStore } from '@/features/listings/store';
import type { Listing, SourceReport } from '@/features/listings/types';
import { track } from '@/lib/analytics';
import { useSettings } from '@/stores/settings';

import { seenIdsOf, useSeenListings } from './seen';

const NO_LISTINGS: readonly Listing[] = [];
const NO_SOURCES: readonly SourceReport[] = [];

export function useCurrentSearch() {
  const mode = useListingSearchStore((s) => s.mode);
  const criteria = useListingSearchStore((s) => s.filters);
  const rates = useSettings((s) => s.fxRates);
  const listings = usePlaceListings(mode, criteria.place);
  const all = listings.data?.listings ?? NO_LISTINGS;
  const results = useMemo(() => filterListings(all, criteria, rates).items, [all, criteria, rates]);
  return {
    mode,
    criteria,
    rates,
    all,
    sources: listings.data?.sources ?? NO_SOURCES,
    results,
    loading: listings.isLoading,
    isError: listings.isError,
    error: listings.error,
    retry: () => void listings.refetch(),
  };
}

export type DiscoverySurface = 'discover' | 'similar' | 'more_homes' | 'shortlist' | 'detail' | 'report';

/** The original listing at its source: a new tab on the web, the in-app browser on a phone. */
export function openListingSource(url: string): void {
  if (Platform.OS === 'web') void Linking.openURL(url);
  else void WebBrowser.openBrowserAsync(url);
}

/** What a card's taps do, the same on every list of homes. */
export function listingActions(mode: string, from: DiscoverySurface) {
  return {
    open(l: Listing) {
      useSeenListings.getState().markSeen(seenIdsOf([l]));
      if (from === 'discover') useAssistantStore.getState().select(l.id);
      track('listing_opened', { mode, from });
      router.push({ pathname: '/listings/[id]', params: { id: l.id } });
    },
    openSource(l: Listing, url: string) {
      useSeenListings.getState().markSeen(seenIdsOf([l]));
      track('listing_source_opened', { mode, from });
      openListingSource(url);
    },
    toggleSave(l: Listing) {
      const saved = useSavedListings.getState();
      if (saved.isSaved(l.id)) saved.remove(l.id);
      else if (saved.save(l)) track('listing_saved', { mode, from });
    },
    similar(l: Listing) {
      track('similar_homes_opened', { mode, from });
      router.push({ pathname: '/similar/[id]', params: { id: l.id } });
    },
  };
}
