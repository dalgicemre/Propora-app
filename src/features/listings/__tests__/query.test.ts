import { TEST_PLACE as SOFIA } from '../places';
import { parseListingQuery } from '../query';

describe('plain-language listing search', () => {
  it('reads the pilot search exactly as a user would type it', () => {
    const q = parseListingQuery('Apartments for sale in Sofia, €100,000–€150,000, with one or two bedrooms and parking.');
    expect(q.filters).toEqual({
      place: SOFIA,
      propertyType: 'apartment',
      currency: 'EUR',
      minPrice: '100000',
      maxPrice: '150000',
      bedrooms: ['1', '2'],
      parking: 'required',
    });
    expect(q.understood).toEqual(['place', 'propertyType', 'price', 'bedrooms', 'parking']);
  });

  it.each([
    ['100-150k EUR', '100000', '150000'],
    ['€100k to €150k', '100000', '150000'],
    ['between 100 000 and 150 000 euro', '100000', '150000'],
    ['from 100.000 € to 150.000 €', '100000', '150000'],
    ['1-1.5m', '1000000', '1500000'],
    ['150,000 - 100,000 EUR', '100000', '150000'],
  ])('reads the price range in "%s"', (text, min, max) => {
    const q = parseListingQuery(text);
    expect(q.filters.minPrice).toBe(min);
    expect(q.filters.maxPrice).toBe(max);
  });

  it.each([
    ['flat under €150k', undefined, '150000'],
    ['up to 150000 EUR', undefined, '150000'],
    ['budget 120k', undefined, '120000'],
    ['over €100,000', '100000', undefined],
    ['at least 100k', '100000', undefined],
    ['100k+', '100000', undefined],
    ['€140,000', undefined, '140000'],
  ])('treats "%s" as a minimum or maximum', (text, min, max) => {
    const q = parseListingQuery(text);
    expect(q.filters.minPrice).toBe(min);
    expect(q.filters.maxPrice).toBe(max);
  });

  it.each([
    ['2 bedrooms', ['2']],
    ['one or two bedrooms', ['1', '2']],
    ['1-2 bedrooms', ['1', '2']],
    ['1 to 3 bedrooms', ['1', '2', '3']],
    ['two-bedroom flat', ['2']],
    ['2br', ['2']],
    ['2+ bedrooms', ['2', '3', '4+']],
    ['at least 3 bedrooms', ['3', '4+']],
    ['2 or more bedrooms', ['2', '3', '4+']],
    ['5 bedrooms', ['4+']],
    ['studio', ['0']],
  ])('reads bedrooms in "%s"', (text, bedrooms) => {
    expect(parseListingQuery(text).filters.bedrooms).toEqual(bedrooms);
  });

  it('does not read bedroom counts, areas or years as prices', () => {
    const q = parseListingQuery('2 bedrooms, 60 m2, built after 2010');
    expect(q.filters.minPrice).toBeUndefined();
    expect(q.filters.maxPrice).toBeUndefined();
    expect(q.filters.bedrooms).toEqual(['2']);
    expect(parseListingQuery('flat 75m²').filters.maxPrice).toBeUndefined();
    expect(parseListingQuery('3rd floor, 4 floor').filters.maxPrice).toBeUndefined();
  });

  it('reads parking only when it is wanted', () => {
    expect(parseListingQuery('with garage').filters.parking).toBe('required');
    expect(parseListingQuery('parking space').filters.parking).toBe('required');
    // Saying parking is not needed clears a parking condition; it never becomes a filter.
    for (const q of ['no parking needed', 'without parking', 'otoparksız daire']) {
      expect([undefined, 'any']).toContain(parseListingQuery(q).filters.parking);
    }
  });

  it('reads Turkish searches', () => {
    const q = parseListingQuery("Sofya'da 100-150 bin euro arası 2+1 otoparklı daire");
    expect(q.filters).toEqual({
      place: SOFIA,
      propertyType: 'apartment',
      currency: 'EUR',
      minPrice: '100000',
      maxPrice: '150000',
      bedrooms: ['2'],
      // The user's own words for the size are kept next to the bedroom count they mean.
      roomRequest: { text: '2+1', convention: 'tr_plus' },
      parking: 'required',
    });
    expect(parseListingQuery('150 bin euro altında iki yatak odalı ev').filters).toEqual({
      propertyType: 'house',
      currency: 'EUR',
      maxPrice: '150000',
      bedrooms: ['2'],
    });
  });

  it('reads Bulgarian searches, where a two-room flat has one bedroom', () => {
    const q = parseListingQuery('Двустаен апартамент в София до 150 000 евро с паркомясто');
    expect(q.filters).toEqual({
      place: SOFIA,
      propertyType: 'apartment',
      currency: 'EUR',
      maxPrice: '150000',
      bedrooms: ['1'],
      roomRequest: { text: 'двустаен', convention: 'bg_rooms' },
      parking: 'required',
    });
    expect(parseListingQuery('тристаен от 100 000 до 150 000 евро').filters).toMatchObject({
      minPrice: '100000',
      maxPrice: '150000',
      bedrooms: ['2'],
    });
    expect([undefined, 'any']).toContain(parseListingQuery('апартамент без паркинг').filters.parking);
  });

  it('returns nothing it did not recognise', () => {
    expect(parseListingQuery('')).toEqual({ filters: {}, understood: [] });
    expect(parseListingQuery('something nice and quiet')).toEqual({ filters: {}, understood: [] });
    expect(parseListingQuery('try a flat').filters.currency).toBeUndefined();
  });

  it('reports a currency on its own', () => {
    expect(parseListingQuery('prices in USD').filters).toEqual({ currency: 'USD' });
    expect(parseListingQuery('prices in USD').understood).toEqual(['currency']);
  });
});
