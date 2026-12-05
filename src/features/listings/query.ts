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

export type QueryFacet = 'market' | 'propertyType' | 'price' | 'currency' | 'bedrooms' | 'parking' | 'purpose';

export type InferredFilters = Partial<
  Pick<
    ListingFilters,
    'market' | 'propertyType' | 'currency' | 'minPrice' | 'maxPrice' | 'bedrooms' | 'parking' | 'purpose' | 'roomRequest'
  >
>;

export interface ParsedListingQuery {
  readonly filters: InferredFilters;
  /** What was recognised, in display order. */
  readonly understood: readonly QueryFacet[];
  /**
   * A room count whose meaning depends on the convention ("2 odalı", "2-room"):
   * two rooms in total, or two bedrooms. The search does not guess; the
   * assistant asks.
   */
  readonly ambiguousRooms?: number;
  /** A single price with no word saying whether it is the lowest or the highest. */
  readonly bareAmount?: { readonly value: string; readonly currency?: string };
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
  bine: 1e3,
  binin: 1e3,
  binden: 1e3,
  bini: 1e3,
  'хил': 1e3,
  'хиляди': 1e3,
  m: 1e6,
  mn: 1e6,
  million: 1e6,
  milyon: 1e6,
  milyona: 1e6,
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

/**
 * Spoken numbers, so a voice transcript like "yüz elli bin" or "one hundred
 * and fifty thousand" reads the same as "150 bin". Turkish words are listed
 * with and without diacritics, because typed text often drops them.
 */
const TR_NUMBERS: Readonly<Record<string, number>> = {
  bir: 1,
  iki: 2,
  'üç': 3,
  uc: 3,
  'dört': 4,
  dort: 4,
  'beş': 5,
  bes: 5,
  'altı': 6,
  alti: 6,
  yedi: 7,
  sekiz: 8,
  dokuz: 9,
  on: 10,
  yirmi: 20,
  otuz: 30,
  'kırk': 40,
  kirk: 40,
  elli: 50,
  'altmış': 60,
  altmis: 60,
  'yetmiş': 70,
  yetmis: 70,
  seksen: 80,
  doksan: 90,
};
const TR_HUNDRED = new Set(['yüz', 'yuz']);
const EN_NUMBERS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const EN_HUNDRED = new Set(['hundred']);
/** Words that join a Turkish room count: "iki artı bir" is "2+1". */
const PLUS_WORDS = new Set(['artı', 'arti', '+', 'plus']);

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
/** Any Turkish form of these is about parking: "otoparklıları", "garajlı", "otoparkı". */
const PARKING_STEMS = ['otopark', 'garaj'];
/** "otoparksız", "otoparksızları": without parking. */
const PARKING_WITHOUT = /^(otopark|garaj)s[ıiuü]z/;
const NEGATION_BEFORE = new Set(['no', 'without', 'not', 'none', 'без', 'не']);
const NEGATION_AFTER = new Set(['yok', 'istemiyorum', 'optional', 'unnecessary', 'not', 'gerekmez', 'не']);
/** Said in the same sentence as parking, these make it a wish rather than a filter. */
const PREFERENCE_WORDS = new Set([
  'tercihen',
  'tercih',
  'tercihim',
  'mümkünse',
  'mumkunse',
  'olursa',
  'olsa',
  'preferably',
  'ideally',
  'prefer',
  'preferred',
  'nice',
  'bonus',
  'plus',
  'possible',
  // Ranking words: "otoparklıları öne al", "parking first" order the list, they do not filter it.
  'öne',
  'önce',
  'öncelik',
  'öncelikli',
  'oncelikli',
  'first',
  'желателно',
]);
/** Said in the same sentence as parking, these make it a filter. */
const REQUIREMENT_WORDS = new Set([
  'şart',
  'sart',
  'şarttır',
  'olmalı',
  'olmali',
  'zorunlu',
  'gerekli',
  'must',
  'required',
  'require',
  'need',
  'needs',
  'essential',
  'mandatory',
  'only',
  'задължително',
]);
/** "şart değil" (not required): parking stops being a filter. */
const NOT_WORDS = new Set(['değil', 'degil', 'not']);

const RENTAL_PURPOSE: readonly (readonly string[])[] = [
  ['kiraya'],
  ['kira', 'getirisi'],
  ['kiralamak', 'için'],
  ['rent', 'out'],
  ['renting', 'out'],
  ['let', 'out'],
  ['buy-to-let'],
  ['buy', 'to', 'let'],
  ['rental', 'income'],
  ['rental', 'investment'],
  ['for', 'rental'],
  ['под', 'наем'],
];
const OWN_USE_PURPOSE: readonly (readonly string[])[] = [
  ['oturmak'],
  ['kendim'],
  ['yaşamak'],
  ['yasamak'],
  ['live', 'in'],
  ['own', 'use'],
  ['to', 'live'],
  ['за', 'живеене'],
];
/** Room counts that mean different things in different countries. */
const AMBIGUOUS_ROOM_WORDS = new Set(['oda', 'odalı', 'odali', 'odası', 'room', 'rooms', 'roomed']);

const AREA_UNITS = new Set(['m2', 'm²', 'sqm', 'sq', 'кв', 'квм', 'кв.м', 'м2', 'м²', 'metrekare', 'square']);
const NOT_MONEY_AFTER = new Set(['floor', 'kat', 'етаж', 'year', 'years', 'yıl', 'yil', 'година', 'години', 'г']);

const MAX_BEFORE = new Set(['under', 'below', 'max', 'maximum', 'budget', 'до', 'maks', 'azami', 'within', '<', 'cheaper']);
const MIN_BEFORE = new Set(['over', 'above', 'from', 'min', 'minimum', 'от', '>', 'starting']);
const MAX_AFTER = new Set(['altında', 'altinda', 'kadar', 'max', 'altı']);
const MIN_AFTER = new Set(['üstü', 'ustu', 'üzeri', 'uzeri', 'üzerinde', 'üstünde', '+']);
const LIMIT_WORDS = new Set(['sınır', 'sınırı', 'siniri', 'sinir', 'limit', 'limiti', 'bound', 'end']);
const UPPER_WORDS = new Set(['üst', 'ust', 'upper', 'top', 'high', 'higher']);
const LOWER_WORDS = new Set(['alt', 'lower', 'bottom', 'low']);
const RANGE_SEPARATORS = new Set(['-', 'to', 've', 'ile', 'ila', 'до', '/']);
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
  for (const w of joinSpokenNumbers(joinPlusCounts(words))) {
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

function singleNumber(w: string | undefined): number | undefined {
  if (w === undefined) return undefined;
  if (/^\d$/.test(w)) return Number(w);
  return TR_NUMBERS[w] ?? EN_NUMBERS[w];
}

/** "bir artı bir", "2 + 1", "two plus one" → "1+1", "2+1". */
function joinPlusCounts(words: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const a = singleNumber(words[i]);
    const b = singleNumber(words[i + 2]);
    if (a !== undefined && b !== undefined && PLUS_WORDS.has(words[i + 1] ?? '') && a <= 9 && b <= 2) {
      out.push(`${a}+${b}`);
      i += 2;
      continue;
    }
    out.push(words[i] ?? '');
  }
  return out;
}

type NumberLanguage = 'tr' | 'en';

function numberWord(w: string | undefined): { lang: NumberLanguage; value?: number; hundred?: boolean } | undefined {
  if (w === undefined) return undefined;
  if (TR_HUNDRED.has(w)) return { lang: 'tr', hundred: true };
  if (EN_HUNDRED.has(w)) return { lang: 'en', hundred: true };
  if (w in TR_NUMBERS) return { lang: 'tr', value: TR_NUMBERS[w] };
  if (w in EN_NUMBERS) return { lang: 'en', value: EN_NUMBERS[w] };
  return undefined;
}

/**
 * Turns runs of number words into digits: "yüz elli" → "150", "one hundred
 * and fifty" → "150". A lone small number word ("bir daire", "the second
 * one") is left alone unless a multiplier follows ("bir milyon"), because it
 * is usually not an amount. Multipliers ("bin", "thousand") stay words, so
 * the price reader handles "150 bin" and "yüz elli bin" the same way.
 */
function joinSpokenNumbers(words: readonly string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    const first = numberWord(words[i]) ?? (words[i] === 'a' && EN_HUNDRED.has(words[i + 1] ?? '') ? { lang: 'en' as const } : undefined);
    if (!first) {
      out.push(words[i] ?? '');
      i++;
      continue;
    }
    let j = i;
    let current = 0;
    let hasHundred = false;
    while (j < words.length) {
      const w = words[j];
      if (w === 'a' && j === i) {
        j++;
        continue;
      }
      // "one hundred and fifty"
      if (w === 'and' && hasHundred && numberWord(words[j + 1])?.lang === 'en') {
        j++;
        continue;
      }
      const n = numberWord(w);
      if (!n || n.lang !== first.lang) break;
      if (n.hundred) {
        current = (current || 1) * 100;
        hasHundred = true;
      } else current += n.value ?? 0;
      j++;
    }
    const count = j - i;
    const next = words[j];
    if (count >= 2 || hasHundred || (next !== undefined && next in MULTIPLIER_WORDS && next !== 'm')) {
      out.push(String(current));
      i = j;
      continue;
    }
    out.push(words[i] ?? '');
    i++;
  }
  return out;
}

const wordAt = (tokens: readonly Token[], i: number): string | undefined => {
  const t = tokens[i];
  return t?.kind === 'word' ? t.text : undefined;
};

function numberWordValue(tokens: readonly Token[], i: number): number | undefined {
  const t = tokens[i];
  if (!t) return undefined;
  if (t.kind === 'num') return t.mult || !/^\d{1,2}$/.test(t.value) ? undefined : Number(t.value);
  return NUMBER_WORDS[t.text] ?? (t.text in TR_NUMBERS && t.text !== 'on' ? TR_NUMBERS[t.text] : undefined);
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
  const plusWords: string[] = [];
  const bgWords: string[] = [];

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
      bgWords.push(w);
      for (const o of bedroomOptionsFrom(bgRooms, false)) bedrooms.add(o);
    }

    // Turkish "2+1": two bedrooms and a living room.
    const plusOne = /^(\d)\+\d$/.exec(w);
    if (plusOne) {
      plusWords.push(w);
      for (const o of bedroomOptionsFrom(Number(plusOne[1]), false)) bedrooms.add(o);
    }

    if (BEDROOM_WORDS.has(w)) readBedroomList(tokens, i, used, bedrooms);
  }

  if (bedrooms.size) filters.bedrooms = BEDROOM_OPTIONS.filter((o) => bedrooms.has(o));
  if (plusWords.length) filters.roomRequest = { text: roomPhrase(tokens, plusWords), convention: 'tr_plus' };
  else if (bgWords.length) filters.roomRequest = { text: bgWords.join(', '), convention: 'bg_rooms' };

  const ambiguousRooms = bedrooms.size ? undefined : readAmbiguousRooms(tokens, used);

  const parking = readParking(text);
  if (parking) filters.parking = parking;

  const purpose = readPurpose(tokens);
  if (purpose) filters.purpose = purpose;

  const bareAmount = readPrices(tokens, used, filters);

  const understood: QueryFacet[] = [];
  if (filters.market) understood.push('market');
  if (filters.propertyType) understood.push('propertyType');
  if (filters.minPrice || filters.maxPrice) understood.push('price');
  else if (filters.currency) understood.push('currency');
  if (filters.bedrooms) understood.push('bedrooms');
  if (filters.parking) understood.push('parking');
  if (filters.purpose) understood.push('purpose');
  return { filters, understood, ambiguousRooms, bareAmount };
}

/** The user's room words as they said them: "1+1 veya 2+1". */
function roomPhrase(tokens: readonly Token[], plusWords: readonly string[]): string {
  const words = tokens.map((t) => (t.kind === 'word' ? t.text : t.raw));
  const first = words.indexOf(plusWords[0] ?? '');
  const last = words.lastIndexOf(plusWords[plusWords.length - 1] ?? '');
  return first >= 0 && last >= first && last - first <= 6 ? words.slice(first, last + 1).join(' ') : plusWords.join(', ');
}

/** "2 odalı", "iki oda", "2-room", "two rooms": a count whose convention is unclear. */
function readAmbiguousRooms(tokens: readonly Token[], used: ReadonlySet<number>): number | undefined {
  for (let i = 0; i < tokens.length; i++) {
    const w = wordAt(tokens, i);
    if (!w || !AMBIGUOUS_ROOM_WORDS.has(w)) continue;
    const j = wordAt(tokens, i - 1) === '-' ? i - 2 : i - 1;
    if (used.has(j)) continue;
    const n = numberWordValue(tokens, j);
    if (n !== undefined && n >= 1 && n <= 6) return n;
  }
  return undefined;
}

function sentences(text: string): string[] {
  return text.split(/[!?;\n]+|\.(?=\s|$)/).filter((x) => x.trim() !== '');
}

/**
 * Parking, read sentence by sentence: "Otopark şart" or a plain "with
 * parking" is a requirement; "Otopark olursa iyi olur" or "parking would be
 * nice" is a preference; "no parking needed" or "şart değil" is no condition.
 */
function readParking(text: string): ListingFilters['parking'] | undefined {
  let result: ListingFilters['parking'] | undefined;
  for (const sentence of sentences(text)) {
    const tokens = tokenize(sentence);
    const words = tokens.map((t) => (t.kind === 'word' ? t.text : ''));
    const at = words.findIndex((w) => isParkingWord(w));
    if (at === -1) continue;
    const w = words[at] ?? '';
    const preferred = words.some((x) => PREFERENCE_WORDS.has(x)) || precededByPhrase(words, ['iyi', 'olur']) || precededByPhrase(words, ['if', 'possible']);
    const requirementAt = words.findIndex((x) => REQUIREMENT_WORDS.has(x));
    const notRequired = requirementAt !== -1 && NOT_WORDS.has(words[requirementAt + 1] ?? '');
    if (parkingNegated(tokens, at, w) || notRequired) result = preferred ? 'preferred' : 'any';
    else if (preferred && requirementAt === -1) result = 'preferred';
    else result = 'required';
  }
  return result;
}

function precededByPhrase(words: readonly string[], phrase: readonly string[]): boolean {
  return words.some((_, i) => phrase.every((p, k) => words[i + k] === p));
}

function readPurpose(tokens: readonly Token[]): ListingFilters['purpose'] | undefined {
  const words = tokens.map((t) => (t.kind === 'word' ? t.text : ''));
  if (RENTAL_PURPOSE.some((p) => precededByPhrase(words, p))) return 'rental';
  if (OWN_USE_PURPOSE.some((p) => precededByPhrase(words, p))) return 'own_use';
  return undefined;
}

function isParkingWord(w: string): boolean {
  return PARKING_WORDS.has(w) || PARKING_STEMS.some((s) => w.startsWith(s));
}

function parkingNegated(tokens: readonly Token[], i: number, w: string): boolean {
  if (PARKING_NEGATIVE_SUFFIXES.some((x) => w.endsWith(x)) || PARKING_WITHOUT.test(w)) return true;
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
): ParsedListingQuery['bareAmount'] {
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
    return undefined;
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
      // "üst sınırı", "upper limit", "tavan": the highest price; "alt sınırı", "lower limit", "taban": the lowest.
      if (LIMIT_WORDS.has(w)) {
        const before = wordAt(tokens, k - 1);
        if (before && UPPER_WORDS.has(before)) return 'max';
        if (before && LOWER_WORDS.has(before)) return 'min';
      }
      if (w === 'tavan') return 'max';
      if (w === 'taban') return 'min';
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

  let bare: ParsedListingQuery['bareAmount'];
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
    if (!context && amounts.length === 1) bare = { value: a.value, currency: a.currency };
    if (context === 'min') filters.minPrice ??= a.value;
    else filters.maxPrice ??= a.value;
    filters.currency ??= a.currency;
  }
  if (!filters.currency) {
    const currency = tokens.map((_, i) => currencyAt(tokens, i)).find(Boolean);
    if (currency) filters.currency = currency;
  }
  return bare;
}
