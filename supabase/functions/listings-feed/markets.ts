/**
 * The cities the live search serves. A city is served only when at least one
 * source covers it; adding a city here does not invent coverage. Each source
 * says how it finds the city (a court district, a town name, a feed filter).
 */
export interface Market {
  readonly key: 'sofia' | 'plovdiv';
  /** As the app names the place (src/features/listings/places.ts). */
  readonly city: string;
  readonly country: 'BG';
  /** The town as Kyero feeds write it, in Latin or Cyrillic letters. */
  readonly townPattern: RegExp;
  /** Coordinates further than `radiusKm` from here are treated as wrong. */
  readonly centre: { readonly lat: number; readonly lon: number };
  readonly radiusKm: number;
  /** The bailiffs' register: the court district (its search value) and the town as the register writes it. */
  readonly bcpea: { readonly court: number; readonly town: string };
}

export const MARKETS: Readonly<Record<Market['key'], Market>> = {
  sofia: {
    key: 'sofia',
    city: 'Sofia',
    country: 'BG',
    townPattern: /^(sofia|sofiya|sofija|софия)(\s*[-(]?\s*(city|grad|град)\)?)?$/i,
    centre: { lat: 42.6977, lon: 23.3219 },
    radiusKm: 30,
    // "София град" is the Sofia City court district.
    bcpea: { court: 28, town: 'гр. София' },
  },
  plovdiv: {
    key: 'plovdiv',
    city: 'Plovdiv',
    country: 'BG',
    townPattern: /^(plovdiv|пловдив)(\s*[-(]?\s*(city|grad|град)\)?)?$/i,
    centre: { lat: 42.1354, lon: 24.7453 },
    radiusKm: 20,
    bcpea: { court: 16, town: 'гр. Пловдив' },
  },
};

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase();

/** The market for a request: `{ city, country }` as the app sends it, or the older `{ market: 'sofia' }`. */
export function marketFor(body: { readonly city?: unknown; readonly country?: unknown; readonly market?: unknown }): Market | undefined {
  if (typeof body.market === 'string') return Object.values(MARKETS).find((m) => m.key === body.market);
  if (typeof body.city !== 'string') return undefined;
  if (body.country !== undefined && body.country !== 'BG') return undefined;
  const city = fold(body.city);
  return Object.values(MARKETS).find((m) => fold(m.city) === city || m.townPattern.test(body.city as string));
}
