/**
 * Puts a changed search in place from a tap (a chip edit, or the widening
 * offered when a search runs out): the list updates, the changed chips are
 * marked, and the assistant treats it as the current search.
 */
import { useAssistantStore } from '@/features/assistant/store';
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
