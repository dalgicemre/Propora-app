/**
 * Reads an agency's property feed in the Kyero XML v3 format, the format
 * many agencies already export to international portals
 * (https://help.kyero.com/estate-agents/xml-import-specification).
 *
 * Every listing returned has what a live listing must have: an id, a link to
 * the original (https), an asking price, a currency, the source's name and
 * the time the feed was read. A property without one of these is left out
 * and counted under the reason. Anything the feed does not state stays
 * unknown: parking is "not stated" unless a feature names it, there is no
 * metro distance without coordinates, and Kyero's <date> (the last update)
 * is not shown as a listing date.
 */
import { XMLParser } from 'fast-xml-parser';

// The shapes the app expects (src/features/listings/types.ts).
export interface FeedSource {
  readonly id: 'feed';
  readonly name: string;
  readonly kind: 'live';
  readonly website?: string;
}

type PropertyType = 'apartment' | 'house' | 'villa' | 'commercial' | 'office' | 'retail' | 'land' | 'other';
type Parking = 'garage' | 'parking_space' | 'none' | 'not_stated';

export interface FeedListing {
  readonly id: string;
  readonly source: FeedSource;
  readonly externalId: string;
  readonly url: string;
  readonly title: string;
  readonly propertyType: PropertyType;
  readonly market: 'sofia';
  readonly country: 'BG';
  readonly city: 'Sofia';
  readonly neighborhood?: string;
  readonly price: string;
  readonly currency: string;
  readonly areaSqm?: string;
  readonly bedrooms?: number;
  readonly parking: Parking;
  readonly location?: { readonly lat: number; readonly lon: number; readonly precision: 'approximate' };
  readonly photos: readonly { readonly uri: string }[];
  readonly description?: string;
  readonly retrievedAt: string;
}

export interface FeedRental {
  readonly id: string;
  readonly source: FeedSource;
  readonly externalId: string;
  readonly url: string;
  readonly title: string;
  readonly propertyType: PropertyType;
  readonly market: 'sofia';
  readonly city: 'Sofia';
  readonly neighborhood?: string;
  /** The landlord's asking rent per month. */
  readonly monthlyRent: string;
  readonly currency: string;
  readonly areaSqm?: string;
  readonly bedrooms?: number;
  readonly furnished?: boolean;
  readonly retrievedAt: string;
}

export const EXCLUSION_REASONS = [
  'no_id',
  'duplicate_id',
  'no_url',
  'no_price',
  'no_currency',
  'not_sale_or_monthly_rent',
  'outside_market',
] as const;
export type ExclusionReason = (typeof EXCLUSION_REASONS)[number];

export interface FeedResult {
  readonly listings: readonly FeedListing[];
  readonly rentals: readonly FeedRental[];
  /** Properties left out, by reason. */
  readonly excluded: Readonly<Partial<Record<ExclusionReason, number>>>;
  readonly feedVersion?: string;
}

export interface FeedOptions {
  readonly source: FeedSource;
  readonly retrievedAt: string;
  /** Show photos only when the agreement allows it. */
  readonly photosAllowed: boolean;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  // Keep every value as written: ids like "007" and prices are not turned into numbers.
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => name === 'property' || name === 'feature' || name === 'image',
});

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v);

function text(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number') return String(v);
  if (isNode(v) && typeof v['#text'] === 'string') return v['#text'].trim() || undefined;
  return undefined;
}

/** A locale-keyed node (<desc><en>…</en></desc>): English, then Bulgarian, then any language. */
function localized(v: unknown): string | undefined {
  const plain = text(v);
  if (plain) return plain;
  if (!isNode(v)) return undefined;
  for (const key of ['en', 'bg']) {
    const t = text(v[key]);
    if (t) return t;
  }
  for (const value of Object.values(v)) {
    const t = text(value);
    if (t) return t;
  }
  return undefined;
}

const SOFIA = /^(sofia|sofiya|sofija|софия)(\s*[-(]?\s*(city|grad|град)\)?)?$/i;

function normalizeType(raw: string | undefined): PropertyType {
  const t = (raw ?? '').toLowerCase();
  if (/apartment|flat|penthouse|studio|duplex|maisonette|апартамент|мезонет|студио/.test(t)) return 'apartment';
  if (/villa|вила/.test(t)) return 'villa';
  if (/house|bungalow|къща/.test(t)) return 'house';
  if (/office|офис/.test(t)) return 'office';
  if (/shop|retail|store|магазин/.test(t)) return 'retail';
  if (/commercial|business|hotel|restaurant|warehouse|industrial|склад|хотел|ресторант/.test(t)) return 'commercial';
  if (/land|plot|парцел|земя|терен/.test(t)) return 'land';
  return 'other';
}

/** Parking only as the features state it. */
function parkingFrom(features: readonly string[]): Parking {
  const all = features.join(' | ').toLowerCase();
  if (/\bno parking\b|without parking|без паркинг|без гараж/.test(all)) return 'none';
  if (/garage|гараж/.test(all)) return 'garage';
  if (/parking|car ?port|паркомясто|паркинг|паркоместа/.test(all)) return 'parking_space';
  return 'not_stated';
}

function furnishedFrom(features: readonly string[], description: string | undefined): boolean | undefined {
  const all = [...features, description ?? ''].join(' | ').toLowerCase();
  if (/partly|partially|semi-?furnished|частично/.test(all)) return undefined;
  if (/\bunfurnished\b|необзаведен/.test(all)) return false;
  if (/\bfurnished\b|обзаведен/.test(all)) return true;
  return undefined;
}

function amount(v: unknown): string | undefined {
  const t = text(v)?.replace(/[\s,]/g, '');
  if (!t || !/^\d{1,12}(\.\d{1,2})?$/.test(t) || Number(t) <= 0) return undefined;
  return t;
}

function count(v: unknown): number | undefined {
  const t = text(v);
  if (!t || !/^\d{1,2}$/.test(t)) return undefined;
  return Number(t);
}

// Coordinates more than 30 km from the centre of Sofia are treated as wrong.
const SOFIA_CENTRE = { lat: 42.6977, lon: 23.3219 };
function locationFrom(v: unknown): FeedListing['location'] {
  if (!isNode(v)) return undefined;
  const lat = Number(text(v.latitude) ?? text(v['@_latitude']));
  const lon = Number(text(v.longitude) ?? text(v['@_longitude']));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return undefined;
  const dLat = (lat - SOFIA_CENTRE.lat) * 111;
  const dLon = (lon - SOFIA_CENTRE.lon) * 111 * Math.cos((SOFIA_CENTRE.lat * Math.PI) / 180);
  if (Math.hypot(dLat, dLon) > 30) return undefined;
  // Feeds rarely say whether the pin is exact, so it is treated as approximate.
  return { lat, lon, precision: 'approximate' };
}

const httpsUrl = (v: string | undefined) => (v && /^https:\/\/[^\s]+$/i.test(v) ? v : undefined);

export class FeedFormatError extends Error {}

export function parseKyeroFeed(xml: string, options: FeedOptions): FeedResult {
  let doc: unknown;
  try {
    doc = parser.parse(xml);
  } catch (e) {
    throw new FeedFormatError(e instanceof Error ? e.message : 'unreadable_xml');
  }
  const root = isNode(doc) ? doc.root : undefined;
  if (!isNode(root)) throw new FeedFormatError('no_root');
  const feedVersion = isNode(root.kyero) ? text(root.kyero.feed_version) : undefined;
  const properties = Array.isArray(root.property) ? root.property.filter(isNode) : [];

  const listings: FeedListing[] = [];
  const rentals: FeedRental[] = [];
  const excluded: Partial<Record<ExclusionReason, number>> = {};
  const seen = new Set<string>();
  const exclude = (reason: ExclusionReason) => {
    excluded[reason] = (excluded[reason] ?? 0) + 1;
  };

  for (const p of properties) {
    const externalId = text(p.id);
    if (!externalId || !/^[\w.-]{1,64}$/.test(externalId)) {
      exclude('no_id');
      continue;
    }
    if (seen.has(externalId)) {
      exclude('duplicate_id');
      continue;
    }
    seen.add(externalId);

    const town = text(p.town);
    if (!town || !SOFIA.test(town)) {
      exclude('outside_market');
      continue;
    }
    const url = httpsUrl(localized(p.url));
    if (!url) {
      exclude('no_url');
      continue;
    }
    const price = amount(p.price);
    if (!price) {
      exclude('no_price');
      continue;
    }
    const currency = text(p.currency)?.toUpperCase();
    if (!currency || !/^[A-Z]{3}$/.test(currency)) {
      exclude('no_currency');
      continue;
    }
    const freq = text(p.price_freq)?.toLowerCase();
    if (freq !== 'sale' && freq !== 'month') {
      exclude('not_sale_or_monthly_rent');
      continue;
    }

    const typeText = text(p.type);
    const propertyType = normalizeType(typeText);
    const neighborhood = text(p.location_detail);
    const area = isNode(p.surface_area) ? amount(p.surface_area.built) : undefined;
    const bedrooms = count(p.beds);
    const features = isNode(p.features) && Array.isArray(p.features.feature) ? p.features.feature.map(localized).filter((f): f is string => !!f) : [];
    const description = localized(p.desc)?.slice(0, 4000);
    const title = localized(p.title) ?? [typeText ?? propertyType, neighborhood ?? 'Sofia'].join(' · ');
    const common = {
      id: `feed:${externalId}`,
      source: options.source,
      externalId,
      url,
      title,
      propertyType,
      market: 'sofia' as const,
      city: 'Sofia' as const,
      ...(neighborhood ? { neighborhood } : {}),
      currency,
      ...(area ? { areaSqm: area } : {}),
      ...(bedrooms === undefined ? {} : { bedrooms }),
      retrievedAt: options.retrievedAt,
    };

    if (freq === 'month') {
      const furnished = furnishedFrom(features, description);
      rentals.push({ ...common, monthlyRent: price, ...(furnished === undefined ? {} : { furnished }) });
      continue;
    }

    const location = locationFrom(p.location);
    const images = isNode(p.images) && Array.isArray(p.images.image) ? p.images.image : [];
    const photos = options.photosAllowed
      ? images
          .map((i) => httpsUrl(isNode(i) ? text(i.url) : undefined))
          .filter((u): u is string => !!u)
          .slice(0, 10)
          .map((uri) => ({ uri }))
      : [];
    listings.push({
      ...common,
      country: 'BG',
      price,
      parking: parkingFrom(features),
      ...(location ? { location } : {}),
      photos,
      ...(description ? { description } : {}),
    });
  }

  return { listings, rentals, excluded, ...(feedVersion ? { feedVersion } : {}) };
}
