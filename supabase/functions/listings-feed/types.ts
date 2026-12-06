/**
 * What the live search returns to the app: the shapes of
 * src/features/listings/types.ts, written out here because the Edge Function
 * cannot import app code.
 */
export type PropertyType = 'apartment' | 'house' | 'villa' | 'commercial' | 'office' | 'retail' | 'land' | 'other';
export type Parking = 'garage' | 'parking_space' | 'none' | 'not_stated';
export type ListingPart = 'price' | 'photos' | 'description' | 'facts' | 'location';

export interface LiveSource {
  readonly id: string;
  readonly name: string;
  readonly kind: 'live';
  readonly website?: string;
  /** What the source's terms let PROPORA show; absent for a feed licensed for display. */
  readonly terms?: { readonly show: readonly ListingPart[]; readonly url?: string };
}

/** A sale by public auction (a bailiff's or an agency's), with the bidding window the source states. */
export interface PublicSale {
  readonly kind: 'public_auction';
  readonly biddingFrom?: string;
  readonly biddingTo?: string;
  /** When the bids are opened, as the source writes it (local time, Europe/Sofia). */
  readonly opensAt?: string;
}

export interface LiveListing {
  readonly id: string;
  readonly source: LiveSource;
  readonly externalId: string;
  /** The listing's own page at the source (https). */
  readonly url: string;
  readonly title: string;
  readonly propertyType?: PropertyType;
  readonly market: string;
  readonly country: 'BG';
  readonly city: string;
  readonly neighborhood?: string;
  readonly price?: string;
  readonly currency?: string;
  readonly areaSqm?: string;
  readonly rooms?: number;
  readonly roomDescription?: string;
  readonly bedrooms?: number;
  readonly floor?: number;
  readonly parking: Parking;
  readonly location?: { readonly lat: number; readonly lon: number; readonly precision: 'approximate' };
  readonly photos: readonly { readonly uri: string }[];
  readonly description?: string;
  readonly listedOn?: string;
  /** When PROPORA last read this listing's own page or the feed that holds it. */
  readonly retrievedAt: string;
  /** Parts the source has that PROPORA does not show, so the card can say they are at the source. */
  readonly withheld?: readonly ListingPart[];
  readonly sale?: PublicSale;
}

export interface LiveRental {
  readonly id: string;
  readonly source: LiveSource;
  readonly externalId: string;
  readonly url: string;
  readonly title: string;
  readonly propertyType: PropertyType;
  readonly market: string;
  readonly city: string;
  readonly neighborhood?: string;
  /** The landlord's asking rent per month. */
  readonly monthlyRent: string;
  readonly currency: string;
  readonly areaSqm?: string;
  readonly bedrooms?: number;
  readonly furnished?: boolean;
  readonly retrievedAt: string;
}

/** One source's answer for one city. */
export interface SourceRead {
  readonly listings: readonly LiveListing[];
  readonly rentals: readonly LiveRental[];
  /** Entries left out, by reason. */
  readonly excluded: Readonly<Record<string, number>>;
}
