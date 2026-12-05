/**
 * Where the user searches: any city, town or country. PROPORA is a global
 * property search; Sofia is only the first place with a source. A place is
 * what the user named. Whether a source has listings there is a separate
 * question, answered by the sources' coverage (providers.ts) and said plainly
 * on screen: a place is never narrowed to the places that have listings.
 *
 * Places are recognised in Turkish, English and Bulgarian sentences: a list
 * of well-known cities, every country PROPORA knows a currency for, and any
 * other name written as a place ("Kazanlak’ta", "in Kazanlak", "в Казанлък"),
 * kept as the user wrote it.
 *
 * Written without Unicode property escapes or lookbehind, like query.ts, so
 * it runs the same on every JavaScript engine the app uses.
 */
import { COUNTRIES, countryName, defaultCurrencyForCountry } from '@/domain/reference';

export interface SearchPlace {
  /**
   * City or town: the English name when PROPORA knows the city, otherwise as
   * the user wrote it. Absent when a whole country is searched.
   */
  readonly city?: string;
  /** ISO 3166-1 alpha-2, when known. */
  readonly country?: string;
}

type Lang = 'tr' | 'en';

/** Sofia: the test case, opened before the user names a place. Its sources are an example selection, labelled as such. */
export const TEST_PLACE: SearchPlace = { city: 'Sofia', country: 'BG' };

interface KnownCity {
  /** English name. */
  readonly city: string;
  readonly country: string;
  readonly tr: string;
  /** Other spellings, including local ones. */
  readonly aliases?: readonly string[];
  /** Also an everyday English word: recognised only when written with a capital. */
  readonly capitalOnly?: boolean;
}

const CITIES: readonly KnownCity[] = [
  { city: 'Sofia', country: 'BG', tr: 'Sofya', aliases: ['sofiya', 'sofija', 'софия'] },
  { city: 'Plovdiv', country: 'BG', tr: 'Filibe', aliases: ['пловдив'] },
  { city: 'Varna', country: 'BG', tr: 'Varna', aliases: ['варна'] },
  { city: 'Burgas', country: 'BG', tr: 'Burgaz', aliases: ['бургас'] },
  { city: 'Bansko', country: 'BG', tr: 'Bansko', aliases: ['банско'] },
  { city: 'Istanbul', country: 'TR', tr: 'İstanbul' },
  { city: 'Ankara', country: 'TR', tr: 'Ankara' },
  { city: 'Izmir', country: 'TR', tr: 'İzmir' },
  { city: 'Antalya', country: 'TR', tr: 'Antalya' },
  { city: 'Bodrum', country: 'TR', tr: 'Bodrum' },
  { city: 'Alanya', country: 'TR', tr: 'Alanya' },
  { city: 'London', country: 'GB', tr: 'Londra' },
  { city: 'Manchester', country: 'GB', tr: 'Manchester' },
  { city: 'Dublin', country: 'IE', tr: 'Dublin' },
  { city: 'Lisbon', country: 'PT', tr: 'Lizbon', aliases: ['lisboa'] },
  { city: 'Porto', country: 'PT', tr: 'Porto' },
  { city: 'Madrid', country: 'ES', tr: 'Madrid' },
  { city: 'Barcelona', country: 'ES', tr: 'Barselona' },
  { city: 'Valencia', country: 'ES', tr: 'Valensiya' },
  { city: 'Malaga', country: 'ES', tr: 'Malaga' },
  { city: 'Alicante', country: 'ES', tr: 'Alicante' },
  { city: 'Marbella', country: 'ES', tr: 'Marbella' },
  { city: 'Paris', country: 'FR', tr: 'Paris' },
  { city: 'Nice', country: 'FR', tr: 'Nice', capitalOnly: true },
  { city: 'Berlin', country: 'DE', tr: 'Berlin' },
  { city: 'Munich', country: 'DE', tr: 'Münih', aliases: ['münchen'] },
  { city: 'Frankfurt', country: 'DE', tr: 'Frankfurt' },
  { city: 'Hamburg', country: 'DE', tr: 'Hamburg' },
  { city: 'Amsterdam', country: 'NL', tr: 'Amsterdam' },
  { city: 'Brussels', country: 'BE', tr: 'Brüksel', aliases: ['bruxelles', 'brussel'] },
  { city: 'Zurich', country: 'CH', tr: 'Zürih', aliases: ['zürich'] },
  { city: 'Geneva', country: 'CH', tr: 'Cenevre', aliases: ['genève'] },
  { city: 'Vienna', country: 'AT', tr: 'Viyana', aliases: ['wien'] },
  { city: 'Rome', country: 'IT', tr: 'Roma', aliases: ['roma'] },
  { city: 'Milan', country: 'IT', tr: 'Milano', aliases: ['milano'] },
  { city: 'Athens', country: 'GR', tr: 'Atina', aliases: ['athina', 'αθήνα'] },
  { city: 'Thessaloniki', country: 'GR', tr: 'Selanik' },
  { city: 'Prague', country: 'CZ', tr: 'Prag', aliases: ['praha'] },
  { city: 'Budapest', country: 'HU', tr: 'Budapeşte' },
  { city: 'Warsaw', country: 'PL', tr: 'Varşova', aliases: ['warszawa'] },
  { city: 'Bucharest', country: 'RO', tr: 'Bükreş', aliases: ['bucurești', 'bucuresti'] },
  { city: 'Belgrade', country: 'RS', tr: 'Belgrad', aliases: ['beograd', 'београд'] },
  { city: 'Zagreb', country: 'HR', tr: 'Zagreb' },
  { city: 'Split', country: 'HR', tr: 'Split', capitalOnly: true },
  { city: 'Budva', country: 'ME', tr: 'Budva' },
  { city: 'Tbilisi', country: 'GE', tr: 'Tiflis' },
  { city: 'Batumi', country: 'GE', tr: 'Batum' },
  { city: 'Limassol', country: 'CY', tr: 'Limasol', aliases: ['lemesos'] },
  { city: 'Valletta', country: 'MT', tr: 'Valletta' },
  { city: 'Dubai', country: 'AE', tr: 'Dubai' },
  { city: 'Abu Dhabi', country: 'AE', tr: 'Abu Dabi' },
  { city: 'Doha', country: 'QA', tr: 'Doha' },
  { city: 'New York', country: 'US', tr: 'New York', aliases: ['nyc'] },
  { city: 'Miami', country: 'US', tr: 'Miami' },
  { city: 'Los Angeles', country: 'US', tr: 'Los Angeles' },
  { city: 'Toronto', country: 'CA', tr: 'Toronto' },
  { city: 'Singapore', country: 'SG', tr: 'Singapur' },
  { city: 'Bangkok', country: 'TH', tr: 'Bangkok' },
  { city: 'Phuket', country: 'TH', tr: 'Phuket' },
  { city: 'Tokyo', country: 'JP', tr: 'Tokyo' },
  { city: 'Sydney', country: 'AU', tr: 'Sidney', aliases: ['sydney'] },
];

/** Turkish country names, so a Turkish screen never depends on the device's locale data. */
const COUNTRY_TR: Readonly<Record<string, string>> = {
  AL: 'Arnavutluk', AU: 'Avustralya', AT: 'Avusturya', AZ: 'Azerbaycan', BH: 'Bahreyn', BE: 'Belçika', BR: 'Brezilya',
  BG: 'Bulgaristan', CA: 'Kanada', CN: 'Çin', HR: 'Hırvatistan', CY: 'Kıbrıs', CZ: 'Çekya', DK: 'Danimarka', EG: 'Mısır',
  EE: 'Estonya', FI: 'Finlandiya', FR: 'Fransa', GE: 'Gürcistan', DE: 'Almanya', GR: 'Yunanistan', HK: 'Hong Kong',
  HU: 'Macaristan', IN: 'Hindistan', ID: 'Endonezya', IE: 'İrlanda', IL: 'İsrail', IT: 'İtalya', JP: 'Japonya',
  KZ: 'Kazakistan', KW: 'Kuveyt', LV: 'Letonya', LT: 'Litvanya', LU: 'Lüksemburg', MY: 'Malezya', MT: 'Malta', MX: 'Meksika',
  ME: 'Karadağ', MA: 'Fas', NL: 'Hollanda', NZ: 'Yeni Zelanda', NO: 'Norveç', OM: 'Umman', PL: 'Polonya', PT: 'Portekiz',
  QA: 'Katar', RO: 'Romanya', SA: 'Suudi Arabistan', RS: 'Sırbistan', SG: 'Singapur', SK: 'Slovakya', SI: 'Slovenya',
  ZA: 'Güney Afrika', ES: 'İspanya', SE: 'İsveç', CH: 'İsviçre', TH: 'Tayland', TR: 'Türkiye', AE: 'Birleşik Arap Emirlikleri',
  GB: 'Birleşik Krallık', US: 'Amerika Birleşik Devletleri',
};

/** Other names people use for a country. */
const COUNTRY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  BG: ['българия'],
  TR: ['turkey', 'turkiye'],
  GB: ['uk', 'england', 'britain', 'great britain', 'ingiltere'],
  US: ['usa', 'abd', 'amerika', 'america', 'united states of america'],
  AE: ['uae', 'bae', 'emirates'],
  CZ: ['czech republic', 'çek cumhuriyeti'],
  NL: ['holland'],
  GR: ['гърция'],
  DE: ['deutschland', 'германия'],
  ES: ['españa', 'испания'],
  PT: ['португалия'],
};

/** Also everyday words: a country name recognised only with a capital (and, when this short, in capitals). */
const CAPITAL_ONLY_NAMES = new Set(['fas', 'katar', 'us', 'oman', 'chad', 'jersey']);

/** Turkish locative with the right vowel and consonant, when the suffix rule would get it wrong. */
const TR_IN_OVERRIDES: Readonly<Record<string, string>> = { ABD: 'ABD’de', BAE: 'BAE’de' };

// --- Matching words -------------------------------------------------------------

const FOLD_MAP: Readonly<Record<string, string>> = {
  ı: 'i', ş: 's', ç: 'c', ğ: 'g', ö: 'o', ü: 'u', â: 'a', î: 'i', û: 'u', á: 'a', à: 'a', ä: 'a', ã: 'a', å: 'a',
  é: 'e', è: 'e', ê: 'e', ë: 'e', í: 'i', ì: 'i', ï: 'i', ó: 'o', ò: 'o', õ: 'o', ô: 'o', ø: 'o', ő: 'o', ú: 'u', ù: 'u',
  ű: 'u', ñ: 'n', ș: 's', ț: 't', ţ: 't', ř: 'r', š: 's', ž: 'z', č: 'c', ć: 'c', đ: 'd', ł: 'l', ß: 'ss', æ: 'ae',
};

/** Lower case without accents, so "Münih", "munih" and "MÜNİH" are the same word. */
export function fold(s: string): string {
  let out = '';
  for (const c of s.replace(/İ/g, 'i').toLowerCase().normalize('NFC')) out += FOLD_MAP[c] ?? c;
  return out.replace(/[̀-ͯ]/g, '').trim();
}

const LETTERS = 'A-Za-z0-9À-ɏͰ-ϿЀ-ӿ';
const WORD = new RegExp(`[${LETTERS}]+(?:[-'’][${LETTERS}]+)*`, 'g');

interface Word {
  readonly raw: string;
  /** Before an apostrophe: "Lizbon" in "Lizbon’da". */
  readonly base: string;
  readonly folded: string;
  /** After an apostrophe, folded: "da". */
  readonly suffix: string;
}

function words(text: string): Word[] {
  return (text.match(WORD) ?? []).map((raw) => {
    const [base = raw, ...rest] = raw.split(/['’]/);
    return { raw, base, folded: fold(base), suffix: fold(rest.join('')) };
  });
}

const isCapital = (s: string) => {
  const c = s.charAt(0);
  return c !== c.toLowerCase() && c === c.toUpperCase();
};

/** Turkish case endings that make a name a place: in, from, at. */
const TR_PLACE_SUFFIXES = new Set(['da', 'de', 'ta', 'te', 'dan', 'den', 'tan', 'ten', 'daki', 'deki', 'taki', 'teki']);
/** Any Turkish case ending after a known name: "Sofya’ya", "Lizbon’un". */
const TR_ANY_SUFFIX = /^(n?d[ae]|n?t[ae]|n?d[ae]n|n?t[ae]n|y?[ae]|y?[iıuü]|n[iıuü]n|[iıuü]n|n?d[ae]ki|n?t[ae]ki)$/;
/** Prepositions before a place: "in Porto", "near Varna", "в Пловдив". */
const PLACE_PREPOSITIONS = new Set(['in', 'near', 'around', 'в', 'във', 'около']);
/** Capitalised words that are not places, though written like one ("150 bin Euro’ya"). */
const NOT_PLACES = new Set([
  'euro', 'avro', 'eur', 'dolar', 'dollar', 'usd', 'sterlin', 'pound', 'gbp', 'lira', 'tl', 'try', 'lev', 'leva', 'bgn',
  'frank', 'dirhem', 'aed', 'ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim',
  'kasim', 'aralik', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar', 'propora', 'airbnb',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
]);

interface Name {
  readonly words: readonly string[];
  readonly place: SearchPlace;
  readonly kind: 'city' | 'country';
  readonly capitalOnly: boolean;
}

const NAMES: readonly Name[] = (() => {
  const out: Name[] = [];
  const add = (name: string, place: SearchPlace, kind: Name['kind'], capitalOnly = false) => {
    const ws = words(name).map((w) => fold(w.raw));
    if (ws.length) out.push({ words: ws, place, kind, capitalOnly: capitalOnly || CAPITAL_ONLY_NAMES.has(fold(name)) });
  };
  for (const c of CITIES) {
    const place = { city: c.city, country: c.country };
    for (const n of new Set([c.city, c.tr, ...(c.aliases ?? [])])) add(n, place, 'city', c.capitalOnly);
  }
  for (const c of COUNTRIES) {
    const place = { country: c.code };
    for (const n of new Set([c.name, COUNTRY_TR[c.code] ?? c.name, ...(COUNTRY_ALIASES[c.code] ?? [])])) add(n, place, 'country');
  }
  // Longest first, so "New York" wins over "York" and "Birleşik Arap Emirlikleri" over shorter names.
  return out.sort((a, b) => b.words.length - a.words.length);
})();

function matchAt(ws: readonly Word[], i: number, name: Name): boolean {
  for (let k = 0; k < name.words.length; k++) {
    const w = ws[i + k];
    const want = name.words[k];
    if (!w || want === undefined) return false;
    const last = k === name.words.length - 1;
    if (w.suffix && (!last || !TR_ANY_SUFFIX.test(w.suffix))) return false;
    // "Sofyada": the place ending joined without an apostrophe.
    const joined = last && !w.suffix && w.folded.startsWith(want) && TR_PLACE_SUFFIXES.has(w.folded.slice(want.length));
    if (w.folded !== want && !joined) return false;
  }
  const first = ws[i]?.base ?? '';
  if (!name.capitalOnly) return true;
  return first.length <= 3 ? first === first.toUpperCase() : isCapital(first);
}

export interface FoundPlace {
  readonly place: SearchPlace;
  /** The words the place was read from, as written. */
  readonly text: string;
}

/**
 * The place a sentence names, if any: a known city (with its country), a
 * country, or another name written as a place. The first one named wins; a
 * city and its country named together ("Sofia, Bulgaria") are one place.
 */
export function findPlace(text: string): FoundPlace | undefined {
  const ws = words(text);
  let city: { place: SearchPlace; text: string; at: number } | undefined;
  let country: { place: SearchPlace; text: string; at: number } | undefined;
  const covered = new Set<number>();

  for (let i = 0; i < ws.length; i++) {
    for (const name of NAMES) {
      if (!matchAt(ws, i, name)) continue;
      const found = { place: name.place, text: ws.slice(i, i + name.words.length).map((w) => w.raw).join(' '), at: i };
      if (name.kind === 'city') city ??= found;
      else country ??= found;
      for (let k = 0; k < name.words.length; k++) covered.add(i + k);
      i += name.words.length - 1;
      break;
    }
  }

  if (city) return { place: city.place, text: city.text };
  const other = unknownPlace(ws, covered);
  if (other) {
    return { place: { city: other.name, ...(country ? { country: country.place.country } : {}) }, text: other.name };
  }
  return country ? { place: country.place, text: country.text } : undefined;
}

const isKnown = (w: Word) => NAMES.some((n) => n.words.length === 1 && n.words[0] === w.folded);

/** A name written as a place but not in PROPORA's list: "Kazanlak’ta", "in Kazanlak", "в Казанлък". */
function unknownPlace(ws: readonly Word[], covered: ReadonlySet<number>): { name: string; at: number } | undefined {
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i]!;
    const plausible = (x: Word | undefined, at = i): x is Word =>
      !!x && !covered.has(at) && x.base.length >= 3 && isCapital(x.base) && !NOT_PLACES.has(x.folded) && !/\d/.test(x.base) && x.base !== x.base.toUpperCase();
    if (TR_PLACE_SUFFIXES.has(w.suffix) && plausible(w) && !isKnown(w)) return { name: w.base, at: i };
    if (PLACE_PREPOSITIONS.has(w.folded) && plausible(ws[i + 1], i + 1) && !isKnown(ws[i + 1]!)) {
      const run: string[] = [];
      for (let j = i + 1; j < ws.length && j <= i + 3; j++) {
        const x = ws[j];
        if (!plausible(x, j) || isKnown(x) || x.suffix) break;
        run.push(x.base);
      }
      if (run.length) return { name: run.join(' '), at: i + 1 };
    }
  }
  return undefined;
}

// --- Places as data --------------------------------------------------------------

function knownCity(place: SearchPlace): KnownCity | undefined {
  if (!place.city) return undefined;
  const f = fold(place.city);
  return CITIES.find(
    (c) => (!place.country || c.country === place.country) && [c.city, c.tr, ...(c.aliases ?? [])].some((n) => fold(n) === f),
  );
}

/** One place, written in its canonical form: a known city keeps its English name and gains its country. */
export function normalizePlace(place: SearchPlace): SearchPlace {
  const known = knownCity(place);
  if (known) return { city: known.city, country: known.country };
  const city = place.city?.trim();
  const country = place.country && /^[A-Z]{2}$/.test(place.country) ? place.country : undefined;
  return { ...(city ? { city } : {}), ...(country ? { country } : {}) };
}

/** A stable key for a place: for caches and comparisons. */
export function placeKey(place: SearchPlace): string {
  const known = knownCity(place);
  return `${known?.country ?? place.country ?? ''}|${fold(known?.city ?? place.city ?? '')}`;
}

export function samePlace(a: SearchPlace | undefined, b: SearchPlace | undefined): boolean {
  return !!a && !!b && placeKey(a) === placeKey(b);
}

function cityNames(place: SearchPlace): ReadonlySet<string> {
  const known = knownCity(place);
  return new Set((known ? [known.city, known.tr, ...(known.aliases ?? [])] : [place.city ?? '']).map(fold));
}

/**
 * Whether something located at `where` (a listing, or the area a source
 * covers) lies in the searched place. A country search takes every city of
 * the country; a city search takes that city only.
 */
export function isInPlace(where: { readonly city?: string; readonly country?: string }, place: SearchPlace): boolean {
  const country = knownCity(place)?.country ?? place.country;
  if (country && where.country && where.country !== country) return false;
  if (!place.city) return !!country && where.country === country;
  if (!where.city) return false;
  return cityNames(place).has(fold(where.city));
}

/** The currency homes are usually priced in at the place, when PROPORA knows it. */
export function currencyForPlace(place: SearchPlace): string | undefined {
  return defaultCurrencyForCountry(knownCity(place)?.country ?? place.country);
}

// --- Places in words ----------------------------------------------------------------

function countryLabel(code: string, lang: Lang, locale: string): string {
  return lang === 'tr' ? (COUNTRY_TR[code] ?? countryName(code, locale)) : countryName(code, locale);
}

/** "Lizbon", "Portekiz", "Kazanlak": the place's own name in the user's language. */
export function placeName(place: SearchPlace, lang: Lang, locale: string): string {
  const known = knownCity(place);
  if (known) return lang === 'tr' ? known.tr : known.city;
  if (place.city) return place.city;
  return place.country ? countryLabel(place.country, lang, locale) : '';
}

/** The country a city is in, for a second line: "Portekiz". Undefined for a country search or an unknown country. */
export function placeCountry(place: SearchPlace, lang: Lang, locale: string): string | undefined {
  const country = knownCity(place)?.country ?? place.country;
  return place.city && country ? countryLabel(country, lang, locale) : undefined;
}

/** "Lizbon, Portekiz" or "Portekiz". */
export function placeLine(place: SearchPlace, lang: Lang, locale: string): string {
  return [placeName(place, lang, locale), placeCountry(place, lang, locale)].filter(Boolean).join(', ');
}

/** Turkish "in": the locative ending after an apostrophe, by vowel harmony and the last sound ("Lizbon’da", "Paris’te"). */
export function turkishLocative(name: string): string {
  if (TR_IN_OVERRIDES[name]) return TR_IN_OVERRIDES[name]!;
  const lower = name.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
  const vowels = lower.match(/[aeıioöuü]/g);
  const last = vowels?.[vowels.length - 1] ?? 'e';
  const back = 'aıou'.includes(last);
  const hard = /[fstkçşhp]$/.test(lower);
  return `${name}’${hard ? 't' : 'd'}${back ? 'a' : 'e'}`;
}

/** "Lizbon’da" or "in Lisbon", for a heading. */
export function placeIn(place: SearchPlace, lang: Lang, locale: string): string {
  const name = placeName(place, lang, locale);
  return lang === 'tr' ? turkishLocative(name) : `in ${name}`;
}

/**
 * Places that start with what the user is typing, for the place picker: known
 * cities first, then countries. Each comes once.
 */
export function suggestPlaces(typed: string, lang: Lang, locale: string, limit = 6): readonly SearchPlace[] {
  const q = fold(typed);
  if (!q) return [];
  const out: SearchPlace[] = [];
  const add = (p: SearchPlace) => {
    if (out.length < limit && !out.some((x) => samePlace(x, p))) out.push(p);
  };
  for (const c of CITIES) {
    if ([c.city, c.tr, ...(c.aliases ?? [])].some((n) => fold(n).startsWith(q))) add({ city: c.city, country: c.country });
  }
  for (const c of COUNTRIES) {
    const names = [c.name, countryLabel(c.code, lang, locale), COUNTRY_TR[c.code] ?? '', ...(COUNTRY_ALIASES[c.code] ?? [])];
    if (names.some((n) => n && fold(n).startsWith(q))) add({ country: c.code });
  }
  return out;
}
