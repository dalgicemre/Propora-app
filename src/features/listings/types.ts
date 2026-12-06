/**
 * Properties for sale found through a listings source. A listing is source
 * data: what the seller or agent states, not checked by PROPORA. Analyses
 * started from a listing keep a ListingOrigin so that link is never lost.
 */
import type { DecimalString, IsoDate, IsoDateTime, PropertyType } from '@/domain/types';

import type { SearchPlace } from './places';

/**
 * Live sources are read from the source when the user searches. Every other
 * listing is `demo`: made-up test listings, or a fixed example copy of real
 * listings (`fixedCopy`). The two kinds are never mixed in one search.
 */
export type ListingSourceKind = 'demo' | 'live';

/**
 * Parts of a listing a source's terms may or may not let PROPORA show.
 * - `price`: the asking price and its currency.
 * - `photos`: the source's photos.
 * - `description`: the listing's own text.
 * - `facts`: type, size, rooms, floor, building, parking, commission and the like.
 * - `location`: the map position (and so the metro distance).
 * The title, the place searched, the source's name and the link to the
 * listing are always shown: a result without them cannot be checked.
 */
export const LISTING_PARTS = ['price', 'photos', 'description', 'facts', 'location'] as const;
export type ListingPart = (typeof LISTING_PARTS)[number];

/** What a source's terms let PROPORA show. */
export interface SourceTerms {
  /** The parts that may be shown; every other part is removed before a listing reaches a screen (see terms.ts). */
  readonly show: readonly ListingPart[];
  /** Where the terms are published, for the record. */
  readonly url?: string;
}

export interface ListingSource {
  readonly id: string;
  readonly name: string;
  readonly kind: ListingSourceKind;
  /** Home page of the source, shown for attribution. */
  readonly website?: string;
  /** What its terms let PROPORA show. Absent: everything the source supplies (a feed licensed for display). */
  readonly terms?: SourceTerms;
  /**
   * Real listings copied once, on `copiedOn`, as an example selection. They
   * are never updated: the price or availability at the source may have
   * changed since, so every screen says so and links to the original.
   */
  readonly fixedCopy?: { readonly copiedOn: IsoDate };
}

/**
 * What the listing says about parking. Only `garage` and `parking_space` count
 * as confirmed parking; a listing that does not mention parking is
 * `not_stated`, never assumed to have it.
 */
export type ParkingInfo = 'garage' | 'parking_space' | 'none' | 'not_stated';

/**
 * Where the listing is, as the source states it. `approximate` covers sources
 * that move the pin to the street or block for privacy. A listing without a
 * location has no metro distance.
 */
export interface ListingLocation {
  readonly lat: number;
  readonly lon: number;
  readonly precision: 'exact' | 'approximate';
}

/** What a photo shows, when the source says: shown on the photo, and a floor plan is never cropped. */
export type PhotoKind = 'floor_plan' | 'exterior' | 'interior';

export interface ListingPhoto {
  /** A web address. Empty when `asset` holds a photo bundled with the app. */
  readonly uri: string;
  /** A photo bundled with the app (the value of `require()`), used by the fixed example selection. */
  readonly asset?: number;
  readonly width?: number;
  readonly height?: number;
  readonly kind?: PhotoKind;
}

/** What the buyer pays the agency, as the source states it. Not stated is left out, never assumed. */
export type BuyerCommission = 'none' | 'charged';

export type Facing = 'north' | 'east' | 'south' | 'west';

export interface Listing {
  /** Unique within PROPORA: `<sourceId>:<externalId>`. */
  readonly id: string;
  readonly source: ListingSource;
  /** The listing's id at its source. */
  readonly externalId: string;
  /** The original listing. Live listings always have one; demo listings never do. */
  readonly url?: string;
  /** The listing's title as the source writes it. */
  readonly title: string;
  /** Absent when the source does not say, or its terms keep the facts off PROPORA. */
  readonly propertyType?: PropertyType;
  readonly market: string;
  /** ISO 3166-1 alpha-2. */
  readonly country: string;
  readonly city: string;
  readonly neighborhood?: string;
  /**
   * Asking price in `currency`. Absent when the source states none or its
   * terms keep it off PROPORA: never estimated, never taken from another listing.
   * Read both through `askingPrice()`.
   */
  readonly price?: DecimalString;
  readonly currency?: string;
  readonly areaSqm?: DecimalString;
  /** Room count as the local market counts it (in Bulgaria the living room is a room). */
  readonly rooms?: number;
  /**
   * The source's own words for the size, e.g. "двустаен" or "2-room". Kept as
   * written because room conventions differ between countries.
   */
  readonly roomDescription?: string;
  /** Bedrooms; 0 is a studio. */
  readonly bedrooms?: number;
  readonly floor?: number;
  readonly totalFloors?: number;
  readonly buildingYear?: number;
  /** The building or project as the source names it, e.g. "Lux Building 9". Homes in the same building can be compared floor by floor. */
  readonly building?: string;
  readonly parking: ParkingInfo;
  readonly buyerCommission?: BuyerCommission;
  /** Which way the flat faces, or only its living room (`part`), as stated. */
  readonly facing?: { readonly direction: Facing; readonly part?: 'living_room' };
  /** A terrace that belongs to the flat, as stated. */
  readonly terrace?: 'roof_terrace' | 'terrace';
  readonly location?: ListingLocation;
  readonly photos: readonly ListingPhoto[];
  readonly description?: string;
  readonly listedOn?: IsoDate;
  /** When PROPORA read the listing from the source. */
  readonly retrievedAt: IsoDateTime;
  /** Parts the source's terms keep off PROPORA: the card says they are at the source, not that they do not exist. */
  readonly withheld?: readonly ListingPart[];
  /** The same home at other sources, when the evidence shows it is the same (see dedupe.ts). */
  readonly alsoListedAt?: readonly ListingCopy[];
  /**
   * A forced sale by public auction (a bailiff's sale), not a sale by the
   * owner: the price is the starting price for bids, and bids are taken only
   * between the stated dates.
   */
  readonly sale?: PublicSale;
}

export interface PublicSale {
  readonly kind: 'public_auction';
  /** First and last day bids are accepted. */
  readonly biddingFrom?: IsoDate;
  readonly biddingTo?: IsoDate;
  /** When the bids are opened, as the source writes it (local time). */
  readonly opensAt?: string;
}

/**
 * How one source answered a live search: `ok` (read now, or within the
 * refresh interval), `stale` (the last read failed; its last successful read,
 * still within the freshness window, is shown and dated) or `failed` (nothing
 * from it is shown).
 */
export type SourceStatus = 'ok' | 'stale' | 'failed';

export interface SourceReport {
  readonly id: string;
  readonly name: string;
  readonly website?: string;
  /** The city the source was asked about. */
  readonly city: string;
  readonly status: SourceStatus;
  /** The source's last successful read. */
  readonly checkedAt?: IsoDateTime;
  /** Listings it gave for the city, before the user's filters. */
  readonly count: number;
}

/** Every listing at a place in one mode, and how each live source answered. */
export interface PlaceListings {
  readonly listings: readonly Listing[];
  /** Live sources only; empty in demo mode. */
  readonly sources: readonly SourceReport[];
}

/** Another source's listing of the same home. */
export interface ListingCopy {
  readonly id: string;
  readonly source: ListingSource;
  readonly url?: string;
  readonly price?: DecimalString;
  readonly currency?: string;
}

/** The asking price and its currency, only when the listing states both. */
export function askingPrice(l: { readonly price?: DecimalString; readonly currency?: string }): { readonly amount: DecimalString; readonly currency: string } | undefined {
  return l.price && l.currency ? { amount: l.price, currency: l.currency } : undefined;
}

export const BEDROOM_OPTIONS = ['0', '1', '2', '3', '4+'] as const;
export type BedroomOption = (typeof BEDROOM_OPTIONS)[number];

export const LISTING_SORTS = ['price_asc', 'price_desc', 'price_per_sqm', 'newest', 'metro_distance'] as const;
export type ListingSort = (typeof LISTING_SORTS)[number];

/**
 * `required` keeps only listings that state a garage or parking space.
 * `preferred` keeps every match but ranks confirmed parking first.
 */
export const PARKING_WISHES = ['any', 'preferred', 'required'] as const;
export type ParkingWish = (typeof PARKING_WISHES)[number];

/** Why the user is buying. Shown with the criteria; rental purpose makes rent evidence the focus. */
export type SearchPurpose = 'rental' | 'own_use';

/**
 * How the user counted rooms: Turkish "2+1" (bedrooms + living room),
 * Bulgarian room counts (the living room is a room) or plain bedrooms.
 */
export type RoomConvention = 'tr_plus' | 'bg_rooms' | 'bedrooms';

/** The user's own words for the size, kept next to the bedroom filter they were read as. */
export interface RoomRequest {
  readonly text: string;
  readonly convention: RoomConvention;
}

export interface ListingFilters {
  /** Where to search: any city or country (see places.ts). */
  readonly place: SearchPlace;
  readonly propertyType?: PropertyType;
  /** Currency the price range is entered in. Listings in other currencies are converted with the user's rates. */
  readonly currency: string;
  readonly minPrice?: DecimalString;
  readonly maxPrice?: DecimalString;
  /** Bedroom counts to include; empty means any. */
  readonly bedrooms: readonly BedroomOption[];
  readonly parking: ParkingWish;
  readonly purpose?: SearchPurpose;
  readonly roomRequest?: RoomRequest;
  readonly sort: ListingSort;
}

export interface ListingSearchResult {
  readonly items: readonly Listing[];
  /** Currency pairs that had no exchange rate, so their listings could not be compared with the price range. */
  readonly missingRates: readonly string[];
  /** Listings left out of a price range only because they state no price. */
  readonly unpriced: number;
}

/**
 * A property offered for rent: the evidence for rent estimates. The rent is
 * the landlord's ASKING rent, not a rent a tenant actually agreed to pay.
 */
export interface RentalListing {
  readonly id: string;
  readonly source: ListingSource;
  readonly externalId: string;
  /** The original listing; demo rentals have none. */
  readonly url?: string;
  readonly title: string;
  readonly propertyType: PropertyType;
  readonly market: string;
  readonly city: string;
  readonly neighborhood?: string;
  /** Asking rent per month in `currency`. */
  readonly monthlyRent: DecimalString;
  readonly currency: string;
  readonly areaSqm?: DecimalString;
  readonly bedrooms?: number;
  readonly roomDescription?: string;
  readonly furnished?: boolean;
  readonly listedOn?: IsoDate;
  readonly retrievedAt: IsoDateTime;
}
