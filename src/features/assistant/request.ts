/**
 * What the app sends to the AI assistant: the request, the current criteria
 * and a few facts per result as the user sees them (position, neighbourhood,
 * asking price, bedrooms, parking, metro distance). No listing ids, links,
 * account data or saved items leave the device, and nothing the server
 * returns can name a listing except by its position on this screen.
 */
import { nearestMetro } from '@/features/listings/metro/distance';
import type { Listing, ListingFilters } from '@/features/listings/types';

import { MAX_RESULTS, type AssistantRequest, type SearchCriteria } from './plan';
import type { Turn } from './store';

const HISTORY_TURNS = 8;
const TEXT_LIMIT = 500;

export function toSearchCriteria(f: ListingFilters): SearchCriteria {
  return {
    place: { ...f.place },
    propertyType: f.propertyType as SearchCriteria['propertyType'],
    currency: f.currency,
    minPrice: f.minPrice,
    maxPrice: f.maxPrice,
    bedrooms: [...f.bedrooms],
    roomRequest: f.roomRequest,
    parking: f.parking,
    purpose: f.purpose,
    sort: f.sort,
  };
}

/** A price as a plain decimal with at most two places, as the schema expects. */
function plainAmount(v: string): string {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? String(Math.round(n * 100) / 100) : '0';
}

export function buildAssistantRequest(input: {
  readonly utterance: string;
  readonly locale: 'en' | 'tr';
  readonly criteria: ListingFilters;
  /** Results as shown, in order. */
  readonly shown: readonly Listing[];
  readonly selectedId?: string;
  readonly turns: readonly Turn[];
}): AssistantRequest {
  const shown = input.shown.slice(0, MAX_RESULTS);
  const selectedAt = input.selectedId ? shown.findIndex((l) => l.id === input.selectedId) : -1;
  return {
    utterance: input.utterance.slice(0, TEXT_LIMIT),
    locale: input.locale,
    criteria: toSearchCriteria(input.criteria),
    results: shown.map((l, i) => {
      const metro = nearestMetro(l);
      return {
        position: i + 1,
        neighborhood: l.neighborhood?.slice(0, 80),
        // A listing that states no price is sent without one, never with a guess.
        ...(l.price && l.currency ? { price: plainAmount(l.price), currency: l.currency } : {}),
        bedrooms: l.bedrooms,
        parking: l.parking,
        metroDistanceM: metro?.meters,
      };
    }),
    selectedPosition: selectedAt === -1 ? null : selectedAt + 1,
    history: input.turns.slice(-HISTORY_TURNS).map((t) => ({ role: t.role, text: t.text.slice(0, TEXT_LIMIT) })),
  };
}
