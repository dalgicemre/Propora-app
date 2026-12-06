/**
 * Flats for sale by public auction, from the register of the Chamber of
 * Private Enforcement Agents (Камара на частните съдебни изпълнители,
 * sales.bcpea.org). Bailiffs must publish each sale there (Civil Procedure
 * Code, art. 487), so the register is public by law; its robots.txt allows
 * every page except /upload/, where the photos and scanned notices are kept.
 *
 * How a search reads it:
 * 1. The register's own search, by court district and flat type, gives the
 *    notices in the city (one page per type; a few pages at most).
 * 2. Each notice's own page is then read and checked: it must still be
 *    there, be a flat in the city, state a starting price, and its bidding
 *    period must not have ended. Only a notice that passes is returned, with
 *    the time its page was read.
 *
 * What is shown, and what is not: the flat type (and the rooms it implies),
 * floor area, floor, district, starting price and the bidding dates. Not the
 * street address, the owners, the bailiff's details or the notice's text,
 * which name private people; and no photos, which sit under /upload/. A
 * notice whose page has photos says so, so the card points to them at the
 * source. Parking counts only when the notice sells a garage or parking
 * space together with the flat.
 */
import type { Market } from './markets.ts';
import type { LiveListing, LiveSource, SourceRead } from './types.ts';

export const BCPEA_BASE = 'https://sales.bcpea.org';

export const BCPEA_SOURCE: LiveSource = {
  id: 'bcpea',
  name: 'BCPEA public sales register',
  kind: 'live',
  website: BCPEA_BASE,
  // Facts and the starting price only: no photos (robots.txt keeps /upload/ closed) and no notice text (it names private people).
  terms: { show: ['price', 'facts'], url: `${BCPEA_BASE}/robots.txt` },
};

/** The register's flat types (its search values) and the room count each states. */
const FLAT_TYPES: readonly { readonly value: number; readonly title: string; readonly rooms?: number; readonly bedrooms?: number }[] = [
  { value: 1, title: 'едностаен апартамент', rooms: 1, bedrooms: 0 },
  { value: 2, title: 'двустаен апартамент', rooms: 2, bedrooms: 1 },
  { value: 3, title: 'тристаен апартамент', rooms: 3, bedrooms: 2 },
  // Four rooms or more: the exact count is in the notice's text, which is not read.
  { value: 4, title: 'многостаен апартамент' },
  { value: 5, title: 'мезонет' },
  { value: 6, title: 'ателие, таван' },
];
export const FLAT_TYPE_VALUES = FLAT_TYPES.map((t) => t.value);

const MAX_PAGES_PER_TYPE = 5;
const PER_PAGE = 36;

// ---------------------------------------------------------------- reading HTML

const ENTITIES: Readonly<Record<string, string>> = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”' };

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m);
}

/** Text of an HTML fragment: tags dropped, entities decoded, white space collapsed. */
export function textOf(html: string): string {
  return decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' '))
    .replace(/[\s ]+/g, ' ')
    .trim();
}

const fold = (s: string) => textOf(s).toLowerCase().replace(/ё/g, 'е');

/** "label → value" pairs of a page section, labels folded to lower case. */
function labelled(section: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /<div class="label">([\s\S]*?)<\/div>\s*<div class="info">([\s\S]*?)<\/div>/g;
  for (const m of section.matchAll(re)) {
    const key = fold(m[1]!);
    if (!out.has(key)) out.set(key, m[2]!);
  }
  return out;
}

const BG_MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "30.11.2026" → "2026-11-30". */
function dottedDate(s: string | undefined): string | undefined {
  const m = s && /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s);
  if (!m) return undefined;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** "Публикувано на 27 ноември 2026 г. в 14:44 часа" → "2026-11-27". */
function publishedDate(s: string | undefined): string | undefined {
  const m = s && /(\d{1,2})\s+([а-я]+)\s+(\d{4})/i.exec(textOf(s));
  if (!m) return undefined;
  const month = BG_MONTHS.indexOf(m[2]!.toLowerCase()) + 1;
  return month ? `${m[3]}-${pad(month)}-${pad(Number(m[1]))}` : undefined;
}

/** "290 160.00 EUR" → { amount: "290160.00", currency: "EUR" }; "146900.00 лв." → BGN. */
export function priceOf(s: string | undefined): { readonly amount: string; readonly currency: string } | undefined {
  if (!s) return undefined;
  const t = textOf(s);
  const currency = /\bEUR\b|€/i.test(t) ? 'EUR' : /лв|\bBGN\b/i.test(t) ? 'BGN' : undefined;
  // The register writes "290 160.00 EUR" (spaces between thousands); the first number is the price.
  const m = /(\d+)(?:[.,](\d{1,2}))?(?![\d.,])/.exec(t.replace(/[\s\u00a0]+(?=\d)/g, ''));
  if (!currency || !m || Number(m[1]) <= 0) return undefined;
  return { amount: m[2] ? `${m[1]}.${m[2]}` : m[1]!, currency };
}

/** "66.95 кв.м" → "66.95". */
function areaOf(s: string | undefined): string | undefined {
  const m = s && /(\d{1,5}(?:[.,]\d{1,2})?)/.exec(textOf(s));
  if (!m) return undefined;
  const v = m[1]!.replace(',', '.');
  return Number(v) > 0 ? v : undefined;
}

/**
 * The district's name and nothing more. The register's "Район" field sometimes
 * holds the whole address ("гр. Пловдив, район Западен, кв. …, ул. … № 13, ап. 3"):
 * only the first part that names a district or quarter is kept, never a street,
 * block, entrance, floor or flat.
 */
export function districtOf(s: string | undefined): string | undefined {
  if (!s) return undefined;
  for (const raw of textOf(s).split(/[,;]/)) {
    const part = raw.replace(/[„“”"«»]/g, '').trim().replace(/^район\s+/i, '').trim();
    if (!part || /^(гр|с)\.\s/i.test(part)) continue;
    if (/\d|№|(?:^|[\s„"])(?:ул|бул|бл|вх|ет|ап|пл)\./i.test(part) || part.length > 40) return undefined;
    return part.charAt(0).toLocaleUpperCase('bg') + part.slice(1);
  }
  return undefined;
}

function floorOf(s: string | undefined): number | undefined {
  const t = s ? textOf(s) : '';
  if (/^\d{1,2}$/.test(t)) return Number(t);
  if (/партер/i.test(t)) return 0;
  return undefined;
}

// ---------------------------------------------------------------- the register's search

export interface ListedNotice {
  readonly id: string;
  readonly title?: string;
  readonly town?: string;
}

/** One page of the register's search: the notices on it, and how many there are in all. */
export function parseListPage(html: string): { readonly total?: number; readonly notices: readonly ListedNotice[] } {
  const total = /до\s*<b>(\d+)<\/b>\s*резултата/.exec(html);
  const notices: ListedNotice[] = [];
  const seen = new Set<string>();
  for (const chunk of html.split('<div class="item__group">').slice(1)) {
    const id = /href="\/properties\/(\d+)"/.exec(chunk)?.[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const fields = labelled(chunk);
    const title = /<div class="title">([\s\S]*?)<\/div>/.exec(chunk)?.[1];
    const town = fields.get('населено място');
    notices.push({ id, ...(title ? { title: textOf(title) } : {}), ...(town ? { town: textOf(town) } : {}) });
  }
  return { ...(total ? { total: Number(total[1]) } : {}), notices };
}

export function listPageUrl(market: Market, type: number, page: number): string {
  return `${BCPEA_BASE}/properties?court=${market.bcpea.court}&type=${type}&perpage=${PER_PAGE}&p=${page}`;
}

// ---------------------------------------------------------------- one notice

export interface Notice {
  readonly id: string;
  readonly title: string;
  readonly price?: { readonly amount: string; readonly currency: string };
  readonly town?: string;
  readonly district?: string;
  readonly areaSqm?: string;
  readonly floor?: number;
  readonly publishedOn?: string;
  readonly biddingFrom?: string;
  readonly biddingTo?: string;
  readonly opensAt?: string;
  readonly hasPhotos: boolean;
  /** Only what the notice says about a garage or parking space sold with the flat. */
  readonly parking: 'garage' | 'parking_space' | 'not_stated';
}

/**
 * The notice's own page, or undefined when the page is not a notice (the
 * register shows its search instead of a notice that was taken down).
 */
export function parseNoticePage(html: string, id: string): Notice | undefined {
  const head = html.slice(html.indexOf('<div class="menu__sub">'), html.indexOf('<div class="wrapper wrapper-single">'));
  const bodyStart = html.indexOf('<div class="item__expanded">');
  if (bodyStart < 0 || !head) return undefined;
  const bodyEnd = html.indexOf('<div class="person_info">', bodyStart);
  const body = html.slice(bodyStart, bodyEnd > 0 ? bodyEnd : undefined);

  const title = /<div class="title">([^<]+)<\/div>/.exec(head)?.[1];
  if (!title) return undefined;
  const fields = labelled(body);
  const term = fields.get('срок');
  const description = fields.get('описание') ?? '';
  return {
    id,
    title: textOf(title),
    ...(() => {
      const price = priceOf(/<div class="price">([\s\S]*?)<\/div>/.exec(head)?.[1]);
      return price ? { price } : {};
    })(),
    ...optional('town', fields.get('населено място') && textOf(fields.get('населено място')!)),
    ...optional('district', districtOf(fields.get('район'))),
    ...optional('areaSqm', areaOf(fields.get('площ'))),
    ...optional('floor', floorOf(fields.get('етаж'))),
    ...optional('publishedOn', publishedDate(/<div class="date">([\s\S]*?)<\/div>/.exec(head)?.[1])),
    ...optional('biddingFrom', dottedDate(term && /от\s*([\d.]+)/.exec(textOf(term))?.[1])),
    ...optional('biddingTo', dottedDate(term && /до\s*([\d.]+)/.exec(textOf(term))?.[1])),
    ...optional('opensAt', fields.get('обявяване на') && textOf(fields.get('обявяване на')!)),
    hasPhotos: /<a class="item-image" href="\/upload\//.test(body),
    parking: parkingSoldWith(textOf(description)),
  };
}

function optional<K extends string, V>(key: K, value: V | undefined | '' | false): { [P in K]?: V } {
  return (value === undefined || value === '' || value === false ? {} : { [key]: value }) as { [P in K]?: V };
}

/**
 * A garage or parking space sold together with the flat ("ведно с … гараж").
 * A building's garage, or one sold on its own, does not count.
 */
export function parkingSoldWith(text: string): Notice['parking'] {
  const t = text.toLowerCase();
  const m = /(?:ведно|заедно)\s+с[^.;]{0,160}?(гараж|паркомясто|паркинг място|място за паркиране)/.exec(t);
  if (!m) return 'not_stated';
  return m[1] === 'гараж' ? 'garage' : 'parking_space';
}

/** Today's date in Sofia, which the register's dates are written in. */
export function sofiaDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export type NoticeExclusion = 'outside_market' | 'not_a_flat' | 'no_price' | 'sale_closed';

/** The notice as a listing, or why it is left out. */
export function noticeToListing(n: Notice, market: Market, retrievedAt: string, now: Date): { readonly listing: LiveListing } | { readonly excluded: NoticeExclusion } {
  if (!n.town || fold(n.town) !== fold(market.bcpea.town)) return { excluded: 'outside_market' };
  const type = FLAT_TYPES.find((t) => t.title === fold(n.title));
  if (!type) return { excluded: 'not_a_flat' };
  if (!n.price) return { excluded: 'no_price' };
  // The bidding ends at the end of its last day; after that the sale is closed.
  if (n.biddingTo && n.biddingTo < sofiaDate(now)) return { excluded: 'sale_closed' };
  return {
    listing: {
      id: `${BCPEA_SOURCE.id}:${n.id}`,
      source: BCPEA_SOURCE,
      externalId: n.id,
      url: `${BCPEA_BASE}/properties/${n.id}`,
      title: n.title,
      propertyType: 'apartment',
      market: market.key,
      country: 'BG',
      city: market.city,
      ...optional('neighborhood', n.district),
      price: n.price.amount,
      currency: n.price.currency,
      ...optional('areaSqm', n.areaSqm),
      ...optional('rooms', type.rooms),
      roomDescription: n.title.toLowerCase(),
      ...optional('bedrooms', type.bedrooms),
      ...optional('floor', n.floor),
      parking: n.parking,
      photos: [],
      ...optional('listedOn', n.publishedOn),
      retrievedAt,
      ...(n.hasPhotos ? { withheld: ['photos' as const] } : {}),
      sale: {
        kind: 'public_auction',
        ...optional('biddingFrom', n.biddingFrom),
        ...optional('biddingTo', n.biddingTo),
        ...optional('opensAt', n.opensAt),
      },
    },
  };
}

// ---------------------------------------------------------------- a search

export interface FetchText {
  /** The page's text, or `undefined` for a page that is not there (404 or 410). Throws when the register does not answer. */
  (url: string): Promise<string | undefined>;
}

/** Notice pages read recently, so a repeated search does not read them again. */
const noticeCache = new Map<string, { readonly at: number; readonly notice: Notice | undefined }>();
const NOTICE_RECHECK_MS = 30 * 60_000;
const CONCURRENCY = 3;

export function clearNoticeCache(): void {
  noticeCache.clear();
}

/**
 * Every flat for sale in the city that the register lists today, each checked
 * against its own page. Throws when the register's search does not answer, so
 * the caller can report the source as failed.
 */
export async function readBcpea(market: Market, fetchText: FetchText, now: () => Date): Promise<SourceRead> {
  const excluded: Record<string, number> = {};
  const exclude = (reason: string) => {
    excluded[reason] = (excluded[reason] ?? 0) + 1;
  };

  // 1. The register's search: every flat type in the court district, the city's notices only.
  const candidates = new Map<string, ListedNotice>();
  for (const type of FLAT_TYPE_VALUES) {
    for (let page = 1; page <= MAX_PAGES_PER_TYPE; page++) {
      const html = await fetchText(listPageUrl(market, type, page));
      if (html === undefined) throw new Error('search page missing');
      const { total, notices } = parseListPage(html);
      for (const n of notices) {
        if (n.town && fold(n.town) !== fold(market.bcpea.town)) continue;
        candidates.set(n.id, n);
      }
      if (!notices.length || total === undefined || page * PER_PAGE >= total) break;
    }
  }

  // 2. Each notice's own page.
  const ids = [...candidates.keys()];
  const listings: LiveListing[] = [];
  let unreachable = 0;
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    await Promise.all(
      ids.slice(i, i + CONCURRENCY).map(async (id) => {
        const cached = noticeCache.get(id);
        let notice: Notice | undefined;
        let at: number;
        if (cached && now().getTime() - cached.at < NOTICE_RECHECK_MS) {
          ({ notice, at } = cached);
        } else {
          let html: string | undefined;
          try {
            html = await fetchText(`${BCPEA_BASE}/properties/${id}`);
          } catch {
            unreachable++;
            exclude('not_verified');
            return;
          }
          at = now().getTime();
          notice = html === undefined ? undefined : parseNoticePage(html, id);
          noticeCache.set(id, { at, notice });
        }
        if (!notice) {
          // The search still lists it, but its page is gone or is not a notice: not shown.
          exclude('removed_at_source');
          return;
        }
        const mapped = noticeToListing(notice, market, new Date(at).toISOString(), now());
        if ('excluded' in mapped) exclude(mapped.excluded);
        else listings.push(mapped.listing);
      }),
    );
  }
  // When most notice pages cannot be read, the register is not answering properly.
  if (ids.length > 0 && unreachable > ids.length / 2) throw new Error('notice pages unreachable');

  listings.sort((a, b) => Number(b.externalId) - Number(a.externalId));
  return { listings, rentals: [], excluded };
}
