/**
 * Puts a changed search in place from a tap (a chip edit, or the widening
 * offered when a search runs out): the list updates, the changed chips are
 * marked, and the assistant treats it as the current search.
 */
import { useAssistantStore } from '@/features/assistant/store';
import { samePlace, type SearchPlace } from '@/features/listings/places';
import { placeCoverage } from '@/features/listings/providers';
import { useListingSearchStore } from '@/features/listings/store';
import type { ListingFilters } from '@/features/listings/types';
import { track } from '@/lib/analytics';

import { changedPreferences, type PreferenceField } from './presentation';

export function applySearch(next: ListingFilters, from: 'chips' | 'expansion'): readonly PreferenceField[] {
  const search = useListingSearchStore.getState();
  const fields = changedPreferences(search.filters, next);
  if (!fields.length && JSON.stringify(search.filters) === JSON.stringify(next)) return fields;
  search.replaceFilters(next);
  const assistant = useAssistantStore.getState();
  assistant.setChanged(fields);
  assistant.setSearched();
  track(from === 'expansion' ? 'search_expanded' : 'preference_changed', { fields: fields.join(','), mode: search.mode });
  return fields;
}

/**
 * Searches another place with the same preferences (the place picker). Prices
 * follow the place unless a price range was set; the list says plainly when
 * no source covers the place.
 */
export function applyPlace(place: SearchPlace): void {
  const search = useListingSearchStore.getState();
  if (samePlace(search.filters.place, place)) return;
  search.openPlace(place);
  const assistant = useAssistantStore.getState();
  assistant.setChanged([]);
  assistant.setSearched();
  const { mode, filters } = useListingSearchStore.getState();
  // The place itself is not sent: only whether PROPORA can show listings there.
  track('place_changed', { mode, coverage: placeCoverage(mode, filters.place) });
}
