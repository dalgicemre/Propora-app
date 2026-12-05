import {
  currencyForPlace,
  findPlace,
  isInPlace,
  normalizePlace,
  placeIn,
  placeLine,
  samePlace,
  suggestPlaces,
  turkishLocative,
} from '../places';

const place = (text: string) => findPlace(text)?.place;

describe('findPlace', () => {
  it('reads a known city in Turkish, English and Bulgarian, with its country', () => {
    expect(place('Sofya’da 150 bin euroya kadar, tercihen otoparklı 1+1 daire bul.')).toEqual({ city: 'Sofia', country: 'BG' });
    expect(place("Lizbon'da 2+1 daire")).toEqual({ city: 'Lisbon', country: 'PT' });
    expect(place('apartment in Porto under 300k')).toEqual({ city: 'Porto', country: 'PT' });
    expect(place('двустаен апартамент в Пловдив')).toEqual({ city: 'Plovdiv', country: 'BG' });
    expect(place('flat in New York below $900k')).toEqual({ city: 'New York', country: 'US' });
    expect(place('Sofyada ev')).toEqual({ city: 'Sofia', country: 'BG' });
    expect(place("Münih'te daire")).toEqual({ city: 'Munich', country: 'DE' });
  });

  it('reads a whole country', () => {
    expect(place("Portekiz'de villa")).toEqual({ country: 'PT' });
    expect(place('house in Spain')).toEqual({ country: 'ES' });
    expect(place("ABD'de ev")).toEqual({ country: 'US' });
    expect(place("Yeni Zelanda'da ev")).toEqual({ country: 'NZ' });
  });

  it('keeps a place it does not know, as written', () => {
    expect(place('Kazanlak’ta 2+1 daire')).toEqual({ city: 'Kazanlak' });
    expect(place('a flat in Kazanlak, Bulgaria')).toEqual({ city: 'Kazanlak', country: 'BG' });
    expect(place('2-room flat in San Sebastián')).toEqual({ city: 'San Sebastián' });
  });

  it('does not read everyday words or currencies as places', () => {
    expect(place('150 bin Euro’ya kadar 2+1 daire')).toBeUndefined();
    expect(place('a nice flat, help us find one')).toBeUndefined();
    expect(place('romantik bir ev')).toBeUndefined();
    expect(place('2+1 daire bul')).toBeUndefined();
  });

  it('prefers the city when a city and a country are named', () => {
    expect(place('Sofia, Bulgaria, two bedrooms')).toEqual({ city: 'Sofia', country: 'BG' });
  });
});

describe('places in words', () => {
  it('writes the Turkish locative by vowel harmony and the last sound', () => {
    expect(turkishLocative('Lizbon')).toBe('Lizbon’da');
    expect(turkishLocative('Paris')).toBe('Paris’te');
    expect(turkishLocative('Berlin')).toBe('Berlin’de');
    expect(turkishLocative('New York')).toBe('New York’ta');
    expect(turkishLocative('Sofya')).toBe('Sofya’da');
    expect(turkishLocative('Birleşik Krallık')).toBe('Birleşik Krallık’ta');
    expect(turkishLocative('ABD')).toBe('ABD’de');
  });

  it('names the place in the user’s language', () => {
    expect(placeIn({ city: 'Lisbon', country: 'PT' }, 'tr', 'tr-TR')).toBe('Lizbon’da');
    expect(placeIn({ city: 'Lisbon', country: 'PT' }, 'en', 'en-GB')).toBe('in Lisbon');
    expect(placeLine({ city: 'Lisbon', country: 'PT' }, 'tr', 'tr-TR')).toBe('Lizbon, Portekiz');
    expect(placeLine({ country: 'BG' }, 'tr', 'tr-TR')).toBe('Bulgaristan');
    expect(placeLine({ city: 'Kazanlak' }, 'tr', 'tr-TR')).toBe('Kazanlak');
  });
});

describe('places as data', () => {
  it('matches listings in a city or a country, never another', () => {
    const sofia = { city: 'Sofia', country: 'BG' };
    expect(isInPlace(sofia, { city: 'Sofia', country: 'BG' })).toBe(true);
    expect(isInPlace(sofia, { city: 'Sofya' })).toBe(true);
    expect(isInPlace(sofia, { country: 'BG' })).toBe(true);
    expect(isInPlace(sofia, { city: 'Plovdiv', country: 'BG' })).toBe(false);
    expect(isInPlace(sofia, { country: 'PT' })).toBe(false);
    expect(isInPlace({ city: 'Kazanlak', country: 'BG' }, { city: 'kazanlak' })).toBe(true);
  });

  it('normalises a known city and compares places by key', () => {
    expect(normalizePlace({ city: 'Lizbon' })).toEqual({ city: 'Lisbon', country: 'PT' });
    expect(samePlace({ city: 'Sofya' }, { city: 'Sofia', country: 'BG' })).toBe(true);
    expect(samePlace({ country: 'BG' }, { city: 'Sofia', country: 'BG' })).toBe(false);
  });

  it('knows the usual currency of a place', () => {
    expect(currencyForPlace({ city: 'London', country: 'GB' })).toBe('GBP');
    expect(currencyForPlace({ country: 'TR' })).toBe('TRY');
    expect(currencyForPlace({ city: 'Kazanlak' })).toBeUndefined();
  });

  it('suggests cities, then countries, for what is typed', () => {
    expect(suggestPlaces('lis', 'tr', 'tr-TR')[0]).toEqual({ city: 'Lisbon', country: 'PT' });
    expect(suggestPlaces('port', 'tr', 'tr-TR')).toEqual(
      expect.arrayContaining([{ city: 'Porto', country: 'PT' }, { country: 'PT' }]),
    );
  });
});
