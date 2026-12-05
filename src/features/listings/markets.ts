/**
 * Markets with property search. Sofia is the pilot: one city, one source at a
 * time, so search results can be checked properly before more are added.
 */
/** Markets with property search; each has a translated name under `markets.<id>`. */
export type MarketId = 'sofia';

export interface ListingMarket {
  readonly id: MarketId;
  /** ISO 3166-1 alpha-2. */
  readonly country: string;
  /** English city name; screens show the translated name from `markets.<id>`. */
  readonly city: string;
  /** Currency listings in this market are priced in. */
  readonly currency: string;
}

/** The first market with property search; opened when no other market is chosen. */
export const PILOT_MARKET: ListingMarket = { id: 'sofia', country: 'BG', city: 'Sofia', currency: 'EUR' };

export const MARKETS: readonly ListingMarket[] = [PILOT_MARKET];

export function marketById(id: string | undefined): ListingMarket | undefined {
  return MARKETS.find((m) => m.id === id);
}

export function marketsInCountry(country: string | undefined): readonly ListingMarket[] {
  return MARKETS.filter((m) => m.country === country);
}
