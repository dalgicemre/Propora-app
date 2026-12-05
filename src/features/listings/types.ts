/**
 * Properties for sale found through a listings source. A listing is source
 * data: what the seller or agent states, not checked by PROPORA. Analyses
 * started from a listing keep a ListingOrigin so that link is never lost.
 */
import type { DecimalString, IsoDate, IsoDateTime, PropertyType } from '@/domain/types';

/** Demo sources hold made-up listings for testing; live sources hold real properties for sale. */
export type ListingSourceKind = 'demo' | 'live';

export interface ListingSource {
  readonly id: string;
  readonly name: string;
  readonly kind: ListingSourceKind;
  /** Home page of the source, shown for attribution. */
  readonly website?: string;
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

export interface ListingPhoto {
  readonly uri: string;
  readonly width?: number;
  readonly height?: number;
}

export interface Listing {
  /** Unique within PROPORA: `<sourceId>:<externalId>`. */
  readonly id: string;
  readonly source: ListingSource;
  /** The listing's id at its source. */
  readonly externalId: string;
  /** The original listing. Live listings always have one; demo listings never do. */
  readonly url?: string;
  readonly title: string;
  readonly propertyType: PropertyType;
  readonly market: string;
  /** ISO 3166-1 alpha-2. */
  readonly country: string;
  readonly city: string;
  readonly neighborhood?: string;
  /** Asking price in `currency`. */
  readonly price: DecimalString;
  readonly currency: string;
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
  readonly parking: ParkingInfo;
  readonly location?: ListingLocation;
  readonly photos: readonly ListingPhoto[];
  readonly description?: string;
  readonly listedOn?: IsoDate;
  /** When PROPORA read the listing from the source. */
  readonly retrievedAt: IsoDateTime;
  /** The same home at other sources, when the evidence shows it is the same (see dedupe.ts). */
  readonly alsoListedAt?: readonly ListingCopy[];
}

/** Another source's listing of the same home. */
export interface ListingCopy {
  readonly id: string;
  readonly source: ListingSource;
  readonly url?: string;
  readonly price: DecimalString;
  readonly currency: string;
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
  readonly market: string;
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
