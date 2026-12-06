/**
 * How Discover words the search preferences and the listings: short chip
 * labels ("100–150 bin €", "1+1 / 2+1"), the room layout in the user's
 * convention, and one factual reason a listing fits the preferences.
 *
 * Every reason comes from the listing's own data compared with the
 * preferences; when the data does not support a reason, none is given.
 */
import { hasConfirmedParking, parkingStatus, type ParkingStatus } from '@/features/listings/filter';
import { nearestMetro, type MetroDistance } from '@/features/listings/metro/distance';
import { askingPrice, type BedroomOption, type Listing, type ListingFilters, type ListingSort } from '@/features/listings/types';
import { D } from '@/lib/finance';

export type Lang = 'tr' | 'en';

/** The preferences shown as chips, in this order. City and "for sale" are in the header. */
export const PREFERENCE_FIELDS = ['propertyType', 'price', 'bedrooms', 'purpose', 'parking', 'sort'] as const;
export type PreferenceField = (typeof PREFERENCE_FIELDS)[number];

const SYMBOLS: Readonly<Record<string, string>> = { EUR: '€', USD: '$', GBP: '£', TRY: '₺' };

function compactParts(value: string, lang: Lang): { readonly n: string; readonly unit: 'k' | 'M' | '' } {
  const v = Number(value);
  const nf = new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { maximumFractionDigits: 1 });
  if (v >= 1_000_000) return { n: nf.format(v / 1_000_000), unit: 'M' };
  if (v >= 1_000) return { n: nf.format(v / 1_000), unit: 'k' };
  return { n: nf.format(v), unit: '' };
}

const TR_UNITS = { k: ' bin', M: ' milyon', '': '' } as const;

/** "100–150 bin €" in Turkish, "€100k–150k" in English. */
export function compactPriceRange(min: string | undefined, max: string | undefined, currency: string, lang: Lang): string {
  const sym = SYMBOLS[currency] ?? currency;
  const a = min ? compactParts(min, lang) : undefined;
  const b = max ? compactParts(max, lang) : undefined;
  if (lang === 'tr') {
    const word = (p: { n: string; unit: 'k' | 'M' | '' }) => `${p.n}${TR_UNITS[p.unit]}`;
    if (a && b) return a.unit === b.unit ? `${a.n}–${word(b)} ${sym}` : `${word(a)} – ${word(b)} ${sym}`;
    if (b) return `${word(b)} ${sym}’ya kadar`;
    if (a) return `${word(a)} ${sym} ve üzeri`;
    return '';
  }
  const word = (p: { n: string; unit: 'k' | 'M' | '' }) => `${p.n}${p.unit}`;
  if (a && b) return `${sym}${word(a)}–${word(b)}`;
  if (b) return `Up to ${sym}${word(b)}`;
  if (a) return `From ${sym}${word(a)}`;
  return '';
}

/** A bedroom count as the user counts rooms: "2+1" in Turkish, "2 bedrooms" in English. */
export function layoutLabel(bedrooms: number, lang: Lang): string {
  if (lang === 'tr') return bedrooms === 0 ? 'Stüdyo' : `${bedrooms}+1`;
  if (bedrooms === 0) return 'Studio';
  return bedrooms === 1 ? '1 bedroom' : `${bedrooms} bedrooms`;
}

function bedroomOptionLabel(o: BedroomOption, lang: Lang): string {
  if (o === '4+') return lang === 'tr' ? '4+1 ve üzeri' : '4+ bedrooms';
  return layoutLabel(Number(o), lang);
}

function bedroomsChip(f: ListingFilters, lang: Lang): string {
  // The Turkish count is kept when the user asked in it, whatever the app language.
  const turkish = lang === 'tr' || f.roomRequest?.convention === 'tr_plus';
  if (turkish) return f.bedrooms.map((b) => bedroomOptionLabel(b, 'tr')).join(' / ');
  const plain = f.bedrooms.filter((b) => b !== '4+' && b !== '0').map(Number);
  if (plain.length === f.bedrooms.length && plain.length > 1) return `${plain.join(' or ')} bedrooms`;
  return f.bedrooms.map((b) => bedroomOptionLabel(b, 'en')).join(', ');
}

const SORT_LABELS: Readonly<Record<Lang, Readonly<Record<Exclude<ListingSort, 'price_asc'>, string>>>> = {
  tr: { price_desc: 'Yüksek fiyat önce', price_per_sqm: 'Düşük m² fiyatı önce', newest: 'En yeni önce', metro_distance: 'Metroya yakın önce' },
  en: { price_desc: 'Highest price first', price_per_sqm: 'Lowest price per m² first', newest: 'Newest first', metro_distance: 'Near the metro first' },
};

const TYPE_LABELS: Readonly<Record<Lang, Readonly<Record<string, string>>>> = {
  tr: { apartment: 'Daire', house: 'Müstakil ev', villa: 'Villa', commercial: 'Ticari', office: 'Ofis', retail: 'Dükkân', land: 'Arsa' },
  en: { apartment: 'Apartment', house: 'House', villa: 'Villa', commercial: 'Commercial', office: 'Office', retail: 'Retail', land: 'Land' },
};

const WORDS = {
  tr: { rental: 'Kiraya vermek için', own_use: 'Oturmak için', preferred: 'Tercihen otoparklı', required: 'Otopark şart' },
  en: { rental: 'To rent out', own_use: 'To live in', preferred: 'Preferably with parking', required: 'Parking required' },
} as const;

/**
 * How a chip binds the search: a `limit` leaves out every listing outside it
 * (the price ceiling, the layout, the type, required parking); a `preference`
 * only orders the list (parking preferred); `context` changes neither the
 * matches nor what counts (the purpose, the order).
 */
export type ChipStrength = 'limit' | 'preference' | 'context';

export interface PreferenceChip {
  readonly field: PreferenceField;
  readonly label: string;
  readonly strength: ChipStrength;
}

function strengthOf(field: PreferenceField, f: ListingFilters): ChipStrength {
  if (field === 'parking') return f.parking === 'preferred' ? 'preference' : 'limit';
  return field === 'purpose' || field === 'sort' ? 'context' : 'limit';
}

/** One short chip per preference that is set. */
export function preferenceChips(f: ListingFilters, lang: Lang): PreferenceChip[] {
  const chips: Omit<PreferenceChip, 'strength'>[] = [];
  if (f.propertyType && f.propertyType !== 'other') chips.push({ field: 'propertyType', label: TYPE_LABELS[lang][f.propertyType] ?? f.propertyType });
  if (f.minPrice || f.maxPrice) chips.push({ field: 'price', label: compactPriceRange(f.minPrice, f.maxPrice, f.currency, lang) });
  if (f.bedrooms.length) chips.push({ field: 'bedrooms', label: bedroomsChip(f, lang) });
  if (f.purpose) chips.push({ field: 'purpose', label: WORDS[lang][f.purpose] });
  if (f.parking !== 'any') chips.push({ field: 'parking', label: WORDS[lang][f.parking] });
  if (f.sort !== 'price_asc') chips.push({ field: 'sort', label: SORT_LABELS[lang][f.sort] });
  return chips.map((c) => ({ ...c, strength: strengthOf(c.field, f) }));
}

/** The preferences a change touched: they are marked on their chips until the next change. */
export function changedPreferences(before: ListingFilters, after: ListingFilters): PreferenceField[] {
  const key = (f: ListingFilters, field: PreferenceField): string => {
    switch (field) {
      case 'price':
        return `${f.minPrice ?? ''}-${f.maxPrice ?? ''}-${f.currency}`;
      case 'bedrooms':
        return f.bedrooms.join(',');
      default:
        return String(f[field] ?? '');
    }
  };
  return PREFERENCE_FIELDS.filter((field) => key(before, field) !== key(after, field));
}

/** The listing's size in the user's convention ("2+1", "Studio"), or nothing when the source gives no bedroom count. */
export function roomLayout(l: Listing, lang: Lang): string | undefined {
  return l.bedrooms === undefined ? undefined : layoutLabel(l.bedrooms, lang);
}

/**
 * One factual reason the listing fits the preferences. An explicit order
 * comes first, so a list sorted by the metro says each listing's distance;
 * then parking the user asked about; then the budget, the layout, the type.
 */
export type MatchReason =
  | { readonly kind: 'parking'; readonly parking: 'garage' | 'parking_space' }
  | { readonly kind: 'metro'; readonly metro: MetroDistance }
  | { readonly kind: 'under_budget'; readonly headroom: string; readonly currency: string }
  | { readonly kind: 'at_budget' }
  | { readonly kind: 'in_range' }
  | { readonly kind: 'layout'; readonly bedrooms: number }
  | { readonly kind: 'type' };

export function matchReason(l: Listing, f: ListingFilters): MatchReason | undefined {
  if (f.sort === 'metro_distance') {
    const metro = nearestMetro(l);
    if (metro) return { kind: 'metro', metro };
  }
  if (f.parking !== 'any' && hasConfirmedParking(l) && (l.parking === 'garage' || l.parking === 'parking_space')) {
    return { kind: 'parking', parking: l.parking };
  }
  const asking = askingPrice(l);
  if (f.maxPrice && asking?.currency === f.currency) {
    const headroom = D(f.maxPrice).minus(asking.amount);
    if (headroom.greaterThanOrEqualTo(1000)) return { kind: 'under_budget', headroom: headroom.toFixed(0), currency: asking.currency };
    if (headroom.greaterThanOrEqualTo(0)) return { kind: 'at_budget' };
  }
  if (f.minPrice && asking?.currency === f.currency && D(asking.amount).greaterThanOrEqualTo(f.minPrice)) return { kind: 'in_range' };
  if (f.bedrooms.length && l.bedrooms !== undefined) return { kind: 'layout', bedrooms: l.bedrooms };
  if (f.propertyType && f.propertyType === l.propertyType) return { kind: 'type' };
  return undefined;
}

/**
 * What the card says about parking or the metro when the user asked about
 * them and the reason line does not already: "no parking", "not stated",
 * "distance unknown". Never left out, so unknown is not read as yes.
 */
export function caveat(l: Listing, f: ListingFilters, reason: MatchReason | undefined): { readonly parking?: ParkingStatus; readonly metroUnknown?: boolean } {
  const parking = f.parking !== 'any' && reason?.kind !== 'parking' ? parkingStatus(l) : undefined;
  const metroUnknown = f.sort === 'metro_distance' && !nearestMetro(l);
  return { ...(parking ? { parking } : {}), ...(metroUnknown ? { metroUnknown } : {}) };
}

/**
 * The one detail a card adds beyond price, place, layout and size, when the
 * source states one: who pays the buyer's commission, a terrace, parking that
 * comes with the flat, which way it faces, or that it is the top floor.
 */
export type CardDetail =
  | { readonly kind: 'commission'; readonly commission: 'none' | 'charged' }
  | { readonly kind: 'terrace'; readonly terrace: 'roof_terrace' | 'terrace' }
  | { readonly kind: 'parking'; readonly parking: 'garage' | 'parking_space' }
  | { readonly kind: 'facing'; readonly direction: 'north' | 'east' | 'south' | 'west'; readonly part?: 'living_room' }
  | { readonly kind: 'top_floor' };

export function cardDetail(l: Listing): CardDetail | undefined {
  if (l.buyerCommission) return { kind: 'commission', commission: l.buyerCommission };
  if (l.terrace) return { kind: 'terrace', terrace: l.terrace };
  if (l.parking === 'garage' || l.parking === 'parking_space') return { kind: 'parking', parking: l.parking };
  if (l.facing) return { kind: 'facing', direction: l.facing.direction, ...(l.facing.part ? { part: l.facing.part } : {}) };
  if (l.floor !== undefined && l.totalFloors !== undefined && l.floor === l.totalFloors && l.floor > 1) return { kind: 'top_floor' };
  return undefined;
}
