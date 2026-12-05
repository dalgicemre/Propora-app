/**
 * Turns a plain-language search ("Apartments in Sofia, €100,000–€150,000,
 * one or two bedrooms, parking") into search filters. Rule-based, with
 * English, Turkish and Bulgarian keywords: no AI service and no network.
 *
 * It only returns what it recognised. The search screen shows those filters
 * so the user can check and change them; anything it did not recognise is
 * simply left to the filters the user already has.
 *
 * Written without Unicode property escapes or lookbehind, so it runs the same
 * on every JavaScript engine the app uses.
 */
import type { PropertyType } from '@/domain/types';
import { D } from '@/lib/finance';

import { MARKETS } from './markets';
import { BEDROOM_OPTIONS, type BedroomOption, type ListingFilters } from './types';

export type QueryFacet = 'market' | 'propertyType' | 'price' | 'currency' | 'bedrooms' | 'parking';

export type InferredFilters = Partial<
  Pick<ListingFilters, 'market' | 'propertyType' | 'currency' | 'minPrice' | 'maxPrice' | 'bedrooms' | 'parking'>
>;

export interface ParsedListingQuery {
  readonly filters: InferredFilters;
  /** What was recognised, in display order. */
  readonly understood: readonly QueryFacet[];
}

// --- Vocabulary ---------------------------------------------------------------

const MARKET_ALIASES: Readonly<Record<string, string>> = {
  sofia: 'sofia',
  sofya: 'sofia',
  sofiya: 'sofia',
  'софия': 'sofia',
};

const CURRENCY_WORDS: Readonly<Record<string, string>> = {
  '€': 'EUR',
  eur: 'EUR',
  euro: 'EUR',
  euros: 'EUR',
  'евро': 'EUR',
  $: 'USD',
  usd: 'USD',
  dollar: 'USD',
  dollars: 'USD',
  dolar: 'USD',
  'долара': 'USD',
  '£': 'GBP',
  gbp: 'GBP',
  pound: 'GBP',
  pounds: 'GBP',
  '₺': 'TRY',
  tl: 'TRY',
  lira: 'TRY',
  bgn: 'BGN',
  lev: 'BGN',
  leva: 'BGN',
  'лв': 'BGN',
  'лева': 'BGN',
};

const MULTIPLIER_WORDS: Readonly<Record<string, number>> = {
  k: 1e3,
  thousand: 1e3,
  bin: 1e3,
  'хил': 1e3,
  'хиляди': 1e3,
  m: 1e6,
  mn: 1e6,
  million: 1e6,
  milyon: 1e6,
  'млн': 1e6,
};

const TYPE_WORDS: Readonly<Record<string, PropertyType>> = {
  apartment: 'apartment',
  apartments: 'apartment',
  flat: 'apartment',
  flats: 'apartment',
  apt: 'apartment',
  condo: 'apartment',
  condos: 'apartment',
  daire: 'apartment',
  daireler: 'apartment',
  dairesi: 'apartment',
  apartman: 'apartment',
  'апартамент': 'apartment',
  'апартаменти': 'apartment',
  house: 'house',
  houses: 'house',
  'müstakil': 'house',
  ev: 'house',
  evler: 'house',
  'къща': 'house',
  'къщи': 'house',
  villa: 'villa',
  villas: 'villa',
  villalar: 'villa',
  'вила': 'villa',
  'вили': 'villa',
  office: 'office',
  offices: 'office',
  ofis: 'office',
  'офис': 'office',
  'офиси': 'office',
  shop: 'retail',
  shops: 'retail',
  retail: 'retail',
  'dükkan': 'retail',
  'магазин': 'retail',
  commercial: 'commercial',
  ticari: 'commercial',
  land: 'land',
  plot: 'land',
  plots: 'land',
  arsa: 'land',
  'парцел': 'land',
  'земя': 'land',
};

const STUDIO_WORDS = new Set(['studio', 'studios', 'stüdyo', 'studyo', 'студио', 'гарсониера']);

/** Bulgarian flat sizes count the living room: a "two-room" flat has one bedroom. */
const BG_ROOM_WORDS: Readonly<Record<string, number>> = {
  'едностаен': 0,
  'едностайни': 0,
  'двустаен': 1,
  'двустайни': 1,
  'тристаен': 2,
  'тристайни': 2,
  'четиристаен': 3,
  'четиристайни': 3,
  'многостаен': 4,
  'многостайни': 4,
};

const BEDROOM_WORDS = new Set([
  'bedroom',
  'bedrooms',
  'bed',
  'beds',
  'br',
  'bd',
  'bdr',
  'yatak',
  'спалня',
  'спални',
]);

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  bir: 1,
  iki: 2,
  'üç': 3,
  'dört': 4,
  'beş': 5,
  'един': 1,
  'една': 1,
  'едно': 1,
  'два': 2,
  'две': 2,
  'три': 3,
  'четири': 4,
  'пет': 5,
};

const PARKING_WORDS = new Set([
  'parking',
  'garage',
  'garages',
  'carpark',
  'otopark',
  'otoparklı',
  'otoparkli',
  'garaj',
  'garajlı',
  'garajli',
  'паркинг',
  'паркомясто',
  'гараж',
]);
const PARKING_NEGATIVE_SUFFIXES = ['sız', 'siz', 'suz', 'süz'];
const PARKING_STEMS = ['otopark', 'garaj'];
const NEGATION_BEFORE = new Set(['no', 'without', 'not', 'none', 'без', 'не']);
const NEGATION_AFTER = new Set(['yok', 'istemiyorum', 'optional', 'unnecessary', 'not', 'gerekmez', 'не']);

const AREA_UNITS = new Set(['m2', 'm²', 'sqm', 'sq', 'кв', 'квм', 'кв.м', 'м2', 'м²', 'metrekare', 'square']);
const NOT_MONEY_AFTER = new Set(['floor', 'kat', 'етаж', 'year', 'years', 'yıl', 'yil', 'година', 'години', 'г']);

const MAX_BEFORE = new Set(['under', 'below', 'max', 'maximum', 'budget', 'до', 'maks', 'azami', 'within', '<', 'cheaper']);
const MIN_BEFORE = new Set(['over', 'above', 'from', 'min', 'minimum', 'от', '>', 'starting']);
const MAX_AFTER = new Set(['altında', 'altinda', 'kadar', 'max', 'altı']);
const MIN_AFTER = new Set(['üstü', 'ustu', 'üzeri', 'uzeri', 'üzerinde', 'üstünde', '+']);
const RANGE_SEPARATORS = new Set(['-', 'to', 've', 'ile', 'до', '/']);
const LIST_SEPARATORS = new Set(['or', 'and', '-', 'to', '/', 'veya', 'ya', 'da', 'ile', 'или', 'и', 'до']);
const AT_LEAST_BEFORE = [['at', 'least'], ['en', 'az'], ['minimum'], ['min'], ['поне']];

// --- Tokens -------------------------------------------------------------------

type Token =
  | { readonly kind: 'num'; readonly value: string; readonly mult?: number; readonly plus?: boolean; readonly raw: string }
  | { readonly kind: 'word'; readonly text: string };

function normalize(text: string): string {
  return text
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/[    ]/g, ' ')
    .replace(/[‐-―−]/g, '-')
    .replace(/([€$£₺<>/-])/g, ' $1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

const EDGE_PUNCTUATION = /^[,.;:!?()"'“”„«»]+|[,.;:!?()"'“”„«»]+$/g;

/** A number with thousands separators or a decimal part, written either way ("150,000", "150.000", "1.5", "1,5"). */
function parseNumberText(s: string): string | null {
  if (/^\d+$/.test(s)) return s;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return s.replace(/,/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return s.replace(/\./g, '').replace(',', '.');
  if (/^\d+[.,]\d{1,2}$/.test(s)) return s.replace(',', '.');
  return null;
}

function tokenize(text: string): Token[] {
  const words = normalize(text)
    .split(' ')
    .map((w) => w.replace(EDGE_PUNCTUATION, ''))
    // Turkish case endings follow an apostrophe: "Sofya'da" is "in Sofia".
    .map((w) => w.split(/['’]/)[0] ?? '')
    .filter((w) => w !== '');
  const tokens: Token[] = [];
  for (const w of words) {
    // "2+1" (Turkish flat sizes) stays a word; it is read as bedrooms.
    if (/^\d\+\d$/.test(w)) {
      tokens.push({ kind: 'word', text: w });
      continue;
    }
    // "2br", "3bed": a number joined to a bedroom word.
    const joinedBedroom = /^(\d+)(br|bd|bdr|bed|beds)$/.exec(w);
    if (joinedBedroom) {
      const [, n = '', word = ''] = joinedBedroom;
      tokens.push({ kind: 'num', value: n, raw: n }, { kind: 'word', text: word });
      continue;
    }
    // "60m2", "60m²": an area.
    const joinedArea = /^(\d+(?:[.,]\d+)?)(m2|m²|sqm|м2|кв\.?м?)$/.exec(w);
    if (joinedArea) {
      const [, n = ''] = joinedArea;
      const v = parseNumberText(n);
      if (v) tokens.push({ kind: 'num', value: v, raw: n }, { kind: 'word', text: 'm2' });
      continue;
    }
    const m = /^(\d[\d.,]*?)(k|m|mn|bin)?(\+)?$/.exec(w);
    if (m) {
      const [, n = '', mult, plus] = m;
      const v = parseNumberText(n);
      if (v !== null) {
        tokens.push({ kind: 'num', value: v, mult: mult ? MULTIPLIER_WORDS[mult] : undefined, plus: !!plus, raw: w });
        continue;
      }
    }
    tokens.push({ kind: 'word', text: w });
  }
  // "100 000": thousands written with a space.
  const merged: Token[] = [];
  for (const tok of tokens) {
    const prev = merged[merged.length - 1];
    if (tok.kind === 'num' && prev?.kind === 'num' && /^\d{1,3}$/.test(prev.raw) && /^\d{3}(k|m|mn|bin)?\+?$/.test(tok.raw)) {
      merged[merged.length - 1] = { ...tok, value: prev.value + tok.value, raw: prev.raw + tok.raw };
      continue;
    }
    merged.push(tok);
  }
  return merged;
}

const wordAt = (tokens: readonly Token[], i: number): string | undefined => {
  const t = tokens[i];
  return t?.kind === 'word' ? t.text : undefined;
};

function numberWordValue(tokens: readonly Token[], i: number): number | undefined {
  const t = tokens[i];
  if (!t) return undefined;
  if (t.kind === 'num') return t.mult || !/^\d{1,2}$/.test(t.value) ? undefined : Number(t.value);
  return NUMBER_WORDS[t.text];
}

function bedroomOptionsFrom(n: number, atLeast: boolean): BedroomOption[] {
  if (n >= 4) return ['4+'];
  return atLeast ? BEDROOM_OPTIONS.slice(BEDROOM_OPTIONS.indexOf(String(n) as BedroomOption)) : [String(n) as BedroomOption];
}

function precededBy(tokens: readonly Token[], i: number, phrase: readonly string[]): boolean {
  return phrase.every((w, k) => wordAt(tokens, i - phrase.length + k) === w);
}

// --- Parsing ------------------------------------------------------------------

export function parseListingQuery(text: string): ParsedListingQuery {
  const tokens = tokenize(text);
  const used = new Set<number>();
  const filters: {
    -readonly [K in keyof InferredFilters]: InferredFilters[K];
  } = {};
  const bedrooms = new Set<BedroomOption>();

  for (let i = 0; i < tokens.length; i++) {
    const w = wordAt(tokens, i);
    if (w === undefined) continue;

    const market = MARKET_ALIASES[w];
    if (market && MARKETS.some((mk) => mk.id === market)) filters.market ??= market;

    const type = TYPE_WORDS[w];
    if (type) filters.propertyType ??= type;

    if (STUDIO_WORDS.has(w)) {
      filters.propertyType ??= 'apartment';
      bedrooms.add('0');
    }

    const bgRooms = BG_ROOM_WORDS[w];
    if (bgRooms !== undefined) {
      filters.propertyType ??= 'apartment';
      for (const o of bedroomOptionsFrom(bgRooms, false)) bedrooms.add(o);
    }

    // Turkish "2+1": two bedrooms and a living room.
    const plusOne = /^(\d)\+\d$/.exec(w);
    if (plusOne) for (const o of bedroomOptionsFrom(Number(plusOne[1]), false)) bedrooms.add(o);

    if (BEDROOM_WORDS.has(w)) readBedroomList(tokens, i, used, bedrooms);

    if (isParkingWord(w) && !parkingNegated(tokens, i, w)) filters.parking = 'required';
  }

  if (bedrooms.size) filters.bedrooms = BEDROOM_OPTIONS.filter((o) => bedrooms.has(o));

  readPrices(tokens, used, filters);

  const understood: QueryFacet[] = [];
  if (filters.market) understood.push('market');
  if (filters.propertyType) understood.push('propertyType');
  if (filters.minPrice || filters.maxPrice) understood.push('price');
  else if (filters.currency) understood.push('currency');
  if (filters.bedrooms) understood.push('bedrooms');
  if (filters.parking) understood.push('parking');
  return { filters, understood };
}

function isParkingWord(w: string): boolean {
  return PARKING_WORDS.has(w) || PARKING_STEMS.some((s) => w.startsWith(s) && PARKING_NEGATIVE_SUFFIXES.some((x) => w.endsWith(x)));
}

function parkingNegated(tokens: readonly Token[], i: number, w: string): boolean {
  if (PARKING_NEGATIVE_SUFFIXES.some((x) => w.endsWith(x))) return true;
  if (NEGATION_BEFORE.has(wordAt(tokens, i - 1) ?? '') || NEGATION_BEFORE.has(wordAt(tokens, i - 2) ?? '')) return true;
  return NEGATION_AFTER.has(wordAt(tokens, i + 1) ?? '');
}

/** Reads the numbers before a bedroom word: "2", "1 or 2", "1-2", "2+", "at least 2", "2 or more". */
function readBedroomList(tokens: readonly Token[], at: number, used: Set<number>, out: Set<BedroomOption>): void {
  let j = at - 1;
  if (wordAt(tokens, j) === '-') j--; // "2-bedroom"
  const found: number[] = [];
  let range = false;
  let atLeast = false;
  // "2 or more bedrooms", "2 and up"
  if (wordAt(tokens, j) === 'more' && (wordAt(tokens, j - 1) === 'or' || wordAt(tokens, j - 1) === 'and')) {
    atLeast = true;
    j -= 2;
  }
  while (j >= 0) {
    const n = numberWordValue(tokens, j);
    if (n === undefined) break;
    found.unshift(n);
    used.add(j);
    const t = tokens[j];
    if (t?.kind === 'num' && t.plus) atLeast = true;
    const sep = wordAt(tokens, j - 1);
    if (sep && LIST_SEPARATORS.has(sep) && numberWordValue(tokens, j - 2) !== undefined) {
      if (sep === '-' || sep === 'to' || sep === 'до') range = true;
      j -= 2;
      continue;
    }
    // "ya da" (Turkish "or") is two words.
    if (sep === 'da' && wordAt(tokens, j - 2) === 'ya' && numberWordValue(tokens, j - 3) !== undefined) {
      j -= 3;
      continue;
    }
    j--;
    break;
  }
  if (!found.length) return;
  if (AT_LEAST_BEFORE.some((p) => precededBy(tokens, j + 1, p))) atLeast = true;
  if (range && found.length === 2) {
    const [a, b] = [Math.min(...found), Math.max(...found)];
    for (let n = a; n <= b; n++) for (const o of bedroomOptionsFrom(n, false)) out.add(o);
    return;
  }
  if (atLeast) {
    for (const o of bedroomOptionsFrom(Math.min(...found), true)) out.add(o);
    return;
  }
  for (const n of found) for (const o of bedroomOptionsFrom(n, false)) out.add(o);
}

interface Amount {
  readonly index: number;
  value: string;
  readonly mult?: number;
  readonly plus?: boolean;
  currency?: string;
  /** Has a currency, a multiplier or a price-sized value: clearly money. */
  readonly marked: boolean;
}

function currencyAt(tokens: readonly Token[], i: number): string | undefined {
  const w = wordAt(tokens, i);
  return w === undefined ? undefined : CURRENCY_WORDS[w];
}

function readPrices(
  tokens: readonly Token[],
  used: ReadonlySet<number>,
  filters: { minPrice?: string; maxPrice?: string; currency?: string },
): void {
  const amounts: Amount[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t?.kind !== 'num' || used.has(i)) continue;
    let next = wordAt(tokens, i + 1);
    let mult = t.mult;
    // A multiplier written as a separate word: "150 bin", "1.5 million", "150 хил".
    if (!mult && next && next in MULTIPLIER_WORDS && next !== 'm') {
      mult = MULTIPLIER_WORDS[next];
      next = wordAt(tokens, i + 2);
    }
    if (next && (AREA_UNITS.has(next) || NOT_MONEY_AFTER.has(next) || next === 'm')) continue;
    // "1.5m" is a price; "60m" is more likely an area.
    if (/\dm$/.test(t.raw) && Number(t.value) >= 20) continue;
    const currency = currencyAt(tokens, i - 1) ?? currencyAt(tokens, i + 1) ?? currencyAt(tokens, i + 2);
    const value = D(t.value).times(mult ?? 1);
    const yearLike = !mult && !currency && /^(19|20)\d\d$/.test(t.value);
    if (yearLike) continue;
    amounts.push({
      index: i,
      value: value.toString(),
      mult,
      plus: t.plus,
      currency,
      marked: !!currency || !!mult || value.greaterThanOrEqualTo(1000),
    });
  }
  if (!amounts.length) {
    const currency = tokens.map((_, i) => currencyAt(tokens, i)).find(Boolean);
    if (currency) filters.currency = currency;
    return;
  }

  const isGap = (from: number, to: number): { ok: boolean; between: boolean } => {
    let sep = false;
    let and = false;
    for (let k = from + 1; k < to; k++) {
      const w = wordAt(tokens, k);
      if (w === undefined) return { ok: false, between: false };
      if (w in CURRENCY_WORDS || w in MULTIPLIER_WORDS) continue;
      if (!sep && RANGE_SEPARATORS.has(w)) {
        sep = true;
        continue;
      }
      if (!sep && (w === 'and' || w === 'и')) {
        and = true;
        sep = true;
        continue;
      }
      return { ok: false, between: false };
    }
    return { ok: sep, between: and };
  };

  const priceContext = (a: Amount): 'min' | 'max' | 'price' | undefined => {
    for (let k = a.index - 1; k >= Math.max(0, a.index - 3); k--) {
      const w = wordAt(tokens, k);
      if (w === undefined) break;
      if (w in CURRENCY_WORDS) continue;
      if (MAX_BEFORE.has(w) || precededBy(tokens, k + 1, ['up', 'to']) || precededBy(tokens, k + 1, ['less', 'than'])) return 'max';
      if (precededBy(tokens, k + 1, ['en', 'fazla']) || precededBy(tokens, k + 1, ['at', 'most'])) return 'max';
      if (MIN_BEFORE.has(w) || precededBy(tokens, k + 1, ['more', 'than']) || precededBy(tokens, k + 1, ['at', 'least'])) return 'min';
      if (w === 'price' || w === 'fiyat' || w === 'цена' || w === 'between' || w === 'arasında') return 'price';
    }
    if (a.plus) return 'min';
    for (let k = a.index + 1; k <= a.index + 3 && k < tokens.length; k++) {
      const w = wordAt(tokens, k);
      if (w === undefined) break;
      if (w in CURRENCY_WORDS || w in MULTIPLIER_WORDS) continue;
      if (MAX_AFTER.has(w)) return 'max';
      if (MIN_AFTER.has(w)) return 'min';
      if (w === 'and' && wordAt(tokens, k + 1) === 'up') return 'min';
      break;
    }
    return undefined;
  };

  const between = (a: Amount) => {
    for (let k = a.index - 1; k >= Math.max(0, a.index - 3); k--) {
      const w = wordAt(tokens, k);
      if (w === 'between' || w === 'от') return true;
      if (w === undefined) return false;
    }
    return false;
  };

  for (let n = 0; n < amounts.length; n++) {
    const a = amounts[n];
    if (!a) continue;
    const b = amounts[n + 1];
    const gap = b ? isGap(a.index, b.index) : { ok: false, between: false };
    if (b && gap.ok && (!gap.between || between(a)) && (a.marked || b.marked || priceContext(a))) {
      // "100-150k": the second number's multiplier applies to both.
      if (!a.mult && b.mult && D(a.value).lessThanOrEqualTo(D(b.value).dividedBy(b.mult))) {
        a.value = D(a.value).times(b.mult).toString();
      }
      const [lo, hi] = D(a.value).lessThanOrEqualTo(b.value) ? [a.value, b.value] : [b.value, a.value];
      filters.minPrice ??= lo;
      filters.maxPrice ??= hi;
      filters.currency ??= a.currency ?? b.currency;
      n++;
      continue;
    }
    const context = priceContext(a);
    if (!a.marked && !context) continue;
    if (context === 'min') filters.minPrice ??= a.value;
    else filters.maxPrice ??= a.value;
    filters.currency ??= a.currency;
  }
  if (!filters.currency) {
    const currency = tokens.map((_, i) => currencyAt(tokens, i)).find(Boolean);
    if (currency) filters.currency = currency;
  }
}
