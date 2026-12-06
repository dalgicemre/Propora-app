/**
 * The comparison report's facts and its summary, worked out from what the
 * two sources state and nothing else. A fact one source leaves out is
 * "not stated" in the table and is never compared: the summary only names a
 * difference both listings give a value for.
 */
import type { SavedListing } from '@/features/listings/saved';
import { askingPrice, type BuyerCommission, type Listing, type ListingPhoto, type ListingSourceKind, type ParkingInfo } from '@/features/listings/types';
import { D } from '@/lib/finance';

export type Letter = 'A' | 'B';

/** One home as the report shows it: the listing when it can still be read, else the record kept when it was saved. */
export interface ReportHome {
  readonly id: string;
  readonly letter: Letter;
  readonly title: string;
  readonly neighborhood?: string;
  readonly city?: string;
  readonly country?: string;
  /** Absent when the listing states no price: the report says "not stated", never a figure. */
  readonly price?: string;
  readonly currency?: string;
  readonly areaSqm?: string;
  readonly bedrooms?: number;
  readonly floor?: number;
  readonly totalFloors?: number;
  readonly building?: string;
  /** Absent when the record kept nothing about it; "not_stated" when the source says nothing. */
  readonly parking?: ParkingInfo;
  readonly buyerCommission?: BuyerCommission;
  readonly url?: string;
  readonly sourceName: string;
  readonly kind: ListingSourceKind;
  /** The date a fixed example copy was made. */
  readonly copiedOn?: string;
  readonly retrievedAt: string;
  readonly externalId?: string;
  readonly photo?: ListingPhoto;
  /** True when the listing could not be read again and the saved record stands in. */
  readonly fromRecord: boolean;
}

export function reportHome(letter: Letter, saved: SavedListing, listing: Listing | null | undefined): ReportHome {
  if (listing) {
    return {
      id: listing.id,
      letter,
      title: listing.title,
      neighborhood: listing.neighborhood,
      city: listing.city,
      country: listing.country,
      price: listing.price,
      currency: listing.currency,
      areaSqm: listing.areaSqm,
      bedrooms: listing.bedrooms,
      floor: listing.floor,
      totalFloors: listing.totalFloors,
      building: listing.building,
      parking: listing.parking,
      buyerCommission: listing.buyerCommission,
      url: listing.url,
      sourceName: listing.source.name,
      kind: listing.source.kind,
      copiedOn: listing.source.fixedCopy?.copiedOn,
      retrievedAt: listing.retrievedAt,
      externalId: listing.externalId,
      photo: listing.photos[0],
      fromRecord: false,
    };
  }
  return {
    id: saved.listingId,
    letter,
    title: saved.title,
    neighborhood: saved.neighborhood,
    city: saved.city,
    country: saved.country,
    price: saved.price,
    currency: saved.currency,
    areaSqm: saved.areaSqm,
    bedrooms: saved.bedrooms,
    floor: saved.floor,
    totalFloors: saved.totalFloors,
    building: saved.building,
    parking: saved.parking,
    buyerCommission: saved.buyerCommission,
    url: saved.url,
    sourceName: saved.sourceName,
    kind: saved.kind,
    copiedOn: saved.copiedOn,
    retrievedAt: saved.retrievedAt,
    externalId: saved.externalId,
    fromRecord: true,
  };
}

/** Price per m², whole units; undefined without a stated price and area. */
export function pricePerSqm(h: Pick<ReportHome, 'price' | 'areaSqm'>): string | undefined {
  if (!h.price || !h.areaSqm || !D(h.areaSqm).greaterThan(0)) return undefined;
  return D(h.price).dividedBy(h.areaSqm).toFixed(0);
}

/** A parking value the source actually states. */
function statedParking(p: ParkingInfo | undefined): Exclude<ParkingInfo, 'not_stated'> | undefined {
  return p && p !== 'not_stated' ? p : undefined;
}

export type OtherDifference =
  | { readonly field: 'floor'; readonly a: number; readonly b: number }
  | { readonly field: 'rooms'; readonly a: number; readonly b: number }
  | { readonly field: 'parking'; readonly a: Exclude<ParkingInfo, 'not_stated'>; readonly b: Exclude<ParkingInfo, 'not_stated'> }
  | { readonly field: 'commission'; readonly a: BuyerCommission; readonly b: BuyerCommission };

export interface ReportSummary {
  /** Undefined when the prices are in different currencies, or either home states none. */
  readonly price?: { readonly same: true } | { readonly same: false; readonly cheaper: Letter; readonly difference: string; readonly currency: string };
  /** Undefined when either area is not stated. */
  readonly area?: { readonly same: true } | { readonly same: false; readonly larger: Letter; readonly difference: string };
  readonly otherCurrency: boolean;
  /** The other stated facts that differ, in the table's order. */
  readonly others: readonly OtherDifference[];
}

/** The key differences between two homes, from stated facts only. */
export function summarize(a: ReportHome, b: ReportHome): ReportSummary {
  const pa = askingPrice(a);
  const pb = askingPrice(b);
  const otherCurrency = !!pa && !!pb && pa.currency !== pb.currency;
  let price: ReportSummary['price'];
  if (pa && pb && !otherCurrency) {
    const diff = D(pa.amount).minus(pb.amount);
    price = diff.isZero()
      ? { same: true }
      : { same: false, cheaper: diff.isNegative() ? 'A' : 'B', difference: diff.abs().toFixed(0), currency: pa.currency };
  }
  let area: ReportSummary['area'];
  if (a.areaSqm && b.areaSqm) {
    const diff = D(a.areaSqm).minus(b.areaSqm);
    area = diff.isZero() ? { same: true } : { same: false, larger: diff.isPositive() ? 'A' : 'B', difference: diff.abs().toDecimalPlaces(2).toString() };
  }
  const others: OtherDifference[] = [];
  if (a.floor !== undefined && b.floor !== undefined && a.floor !== b.floor) others.push({ field: 'floor', a: a.floor, b: b.floor });
  if (a.bedrooms !== undefined && b.bedrooms !== undefined && a.bedrooms !== b.bedrooms) others.push({ field: 'rooms', a: a.bedrooms, b: b.bedrooms });
  const parkA = statedParking(a.parking);
  const parkB = statedParking(b.parking);
  if (parkA && parkB && parkA !== parkB) others.push({ field: 'parking', a: parkA, b: parkB });
  if (a.buyerCommission && b.buyerCommission && a.buyerCommission !== b.buyerCommission) {
    others.push({ field: 'commission', a: a.buyerCommission, b: b.buyerCommission });
  }
  return { price, area, otherCurrency, others };
}

/** Two distinct saved homes to compare: the ones asked for when both are saved, else the two saved last. */
export function pickPair(items: readonly SavedListing[], a?: string, b?: string): readonly [SavedListing, SavedListing] | undefined {
  const find = (id?: string) => (id ? items.find((s) => s.listingId === id) : undefined);
  const first = find(a);
  const second = find(b);
  if (first && second && first.listingId !== second.listingId) return [first, second];
  if (items.length < 2) return undefined;
  return [items[0]!, items[1]!];
}
