/**
 * Searching anywhere: what each place can show, the currency a search uses,
 * and the honest answer where no source covers the place.
 */
import { composeReply } from '@/features/assistant/reply';
import type { Formatters } from '@/hooks/useFormat';
import { i18n } from '@/i18n';

import { SOFIA_DEMO_LISTINGS } from '../demo/sofia';
import { TEST_PLACE as SOFIA } from '../places';
import { placeCoverage, placesWithListings, searchListings } from '../providers';
import { useSavedListings } from '../saved';
import { defaultFilters, useListingSearchStore } from '../store';

const LISBON = { city: 'Lisbon', country: 'PT' };

describe('what a place can show', () => {
  it('has the labelled example selection in Sofia and nothing anywhere else', async () => {
    expect(placeCoverage('demo', SOFIA)).toBe('example');
    expect(placeCoverage('demo', { country: 'BG' })).toBe('example');
    expect(placeCoverage('demo', LISBON)).toBe('none');
    expect(placeCoverage('demo', { city: 'Kazanlak' })).toBe('none');
    expect(placesWithListings('demo')).toEqual([SOFIA]);
    // Nothing is borrowed from another place to fill the list.
    expect(await searchListings('demo', LISBON)).toEqual([]);
    expect(await searchListings('demo', { country: 'PT' })).toEqual([]);
  });

  it('has no live source anywhere in this build', () => {
    expect(placeCoverage('live', SOFIA)).toBe('none');
    expect(placesWithListings('live')).toEqual([]);
  });
});

describe('the currency of a search', () => {
  beforeEach(() => useListingSearchStore.setState({ filters: defaultFilters(SOFIA), mode: 'demo', seeded: false }));

  it('starts in the place’s usual currency, and keeps the user’s for a place it does not know', () => {
    expect(defaultFilters(LISBON).currency).toBe('EUR');
    expect(defaultFilters({ city: 'Istanbul', country: 'TR' }).currency).toBe('TRY');
    expect(defaultFilters({ country: 'JP' }).currency).toBe('JPY');
    expect(defaultFilters({ city: 'Kazanlak' }, 'USD').currency).toBe('USD');
  });

  it('follows the place when no price range is set', () => {
    useListingSearchStore.getState().openPlace({ city: 'London', country: 'GB' });
    const { filters } = useListingSearchStore.getState();
    expect(filters.place).toEqual({ city: 'London', country: 'GB' });
    expect(filters.currency).toBe('GBP');
  });

  it('keeps a price range in the currency the user gave it, and every other preference', () => {
    useListingSearchStore.getState().setFilters({ maxPrice: '150000', bedrooms: ['2'], parking: 'required' });
    useListingSearchStore.getState().openPlace({ city: 'London', country: 'GB' });
    const { filters } = useListingSearchStore.getState();
    expect(filters).toMatchObject({ currency: 'EUR', maxPrice: '150000', bedrooms: ['2'], parking: 'required' });
  });
});

describe('saved homes from before places were kept', () => {
  it('are placed in Sofia, the only market then', async () => {
    const options = useSavedListings.persist.getOptions();
    const old = { items: [{ listingId: 'a', market: 'sofia', title: 'x' }, { listingId: 'b', title: 'y' }] };
    const migrated = (await options.migrate?.(old, 2)) as { items: { city?: string; country?: string }[] };
    expect(migrated.items[0]).toMatchObject({ city: 'Sofia', country: 'BG' });
    expect(migrated.items[1]?.city).toBeUndefined();
  });

  it('keep the place of a new save', () => {
    useSavedListings.setState({ items: [] });
    useSavedListings.getState().save(SOFIA_DEMO_LISTINGS[0]!);
    expect(useSavedListings.getState().items[0]).toMatchObject({ city: 'Sofia', country: 'BG' });
  });
});

describe('the reply where no source covers the place', () => {
  const t = i18n.t.bind(i18n);
  const fmt = {} as Formatters;

  it('says no source is connected, instead of "nothing matches"', async () => {
    await i18n.changeLanguage('tr');
    const text = composeReply([{ kind: 'search', mode: 'new', changed: ['place'] }], {
      t,
      fmt,
      criteria: defaultFilters(LISBON),
      results: [],
      hasResultsBefore: false,
      noSource: true,
    });
    expect(text).toContain('Lizbon için henüz bağlı bir ilan kaynağı yok');
    expect(text).not.toContain('Uyan ilan yok');
    await i18n.changeLanguage('en');
    expect(
      composeReply([{ kind: 'search', mode: 'new', changed: ['place'] }], { t, fmt, criteria: defaultFilters(LISBON), results: [], hasResultsBefore: false, noSource: true }),
    ).toContain('No listing source is connected for Lisbon yet');
  });
});
