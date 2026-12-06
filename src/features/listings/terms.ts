/**
 * A source's usage terms, applied where listings enter the app (providers.ts),
 * so no screen, report or saved record can show a part the source does not
 * allow. A removed part is noted in `withheld`: the card then says it is at
 * the source, rather than that the listing has none.
 */
import type { Listing, ListingCopy, ListingPart } from './types';

function allowed(l: Pick<Listing, 'source'>, part: ListingPart): boolean {
  const terms = l.source.terms;
  return !terms || terms.show.includes(part);
}

function copyWithinTerms(c: ListingCopy): ListingCopy {
  if (allowed(c, 'price')) return c;
  const { price: _price, currency: _currency, ...rest } = c;
  return rest;
}

/** The listing as its source's terms let PROPORA show it. Never adds anything. */
export function withinTerms(l: Listing): Listing {
  const withheld: ListingPart[] = [];
  let out: Listing = l;
  const drop = (part: ListingPart, present: boolean, strip: (x: Listing) => Listing) => {
    if (allowed(l, part)) return;
    if (present) withheld.push(part);
    out = strip(out);
  };
  drop('price', !!(l.price || l.currency), ({ price: _p, currency: _c, ...x }) => x);
  drop('photos', l.photos.length > 0, (x) => ({ ...x, photos: [] }));
  drop('description', !!l.description, ({ description: _d, ...x }) => x);
  drop('location', !!l.location, ({ location: _l, ...x }) => x);
  drop(
    'facts',
    [l.propertyType, l.areaSqm, l.rooms, l.roomDescription, l.bedrooms, l.floor, l.totalFloors, l.buildingYear, l.building, l.buyerCommission, l.facing, l.terrace].some(
      (v) => v !== undefined,
    ) || l.parking !== 'not_stated',
    ({ propertyType: _t, areaSqm: _a, rooms: _r, roomDescription: _rd, bedrooms: _b, floor: _f, totalFloors: _tf, buildingYear: _y, building: _bu, buyerCommission: _bc, facing: _fa, terrace: _te, ...x }) => ({
      ...x,
      parking: 'not_stated',
    }),
  );
  if (l.alsoListedAt) out = { ...out, alsoListedAt: l.alsoListedAt.map(copyWithinTerms) };
  return withheld.length ? { ...out, withheld: [...new Set([...(l.withheld ?? []), ...withheld])] } : out;
}

/**
 * What a card can say about a home:
 * - `rich`: a photo, and what the source states;
 * - `text`: no photo, but a price or facts to read;
 * - `link`: a title, the place and a link only. The card points to the source for the rest.
 */
export type ListingShape = 'rich' | 'text' | 'link';

export function listingShape(l: Listing): ListingShape {
  if (l.photos.length) return 'rich';
  const facts = l.areaSqm !== undefined || l.bedrooms !== undefined || l.rooms !== undefined || l.floor !== undefined || !!l.building;
  return l.price || facts ? 'text' : 'link';
}

/** "imoti.bg": where a link goes, so the reader can see it before tapping. Undefined for anything that is not a web address. */
export function linkDomain(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const m = /^https?:\/\/([^/?#:]+)/i.exec(url.trim());
  return m?.[1]?.toLowerCase().replace(/^www\./, '');
}
