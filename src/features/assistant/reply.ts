/**
 * The assistant's words. Every reply is composed here from the outcome of a
 * plan and the app's own numbers (result counts, prices, positions), in the
 * user's language. The AI model never writes the reply, so it can never put
 * a price, link or return on screen that the app did not compute.
 */
import type { TFunction } from 'i18next';

import { parkingStatus } from '@/features/listings/filter';
import { nearestMetro } from '@/features/listings/metro/distance';
import type { Listing, ListingFilters } from '@/features/listings/types';
import type { Formatters } from '@/hooks/useFormat';

import type { Outcome } from './execute';
import type { CriteriaPatch } from './plan';

export type ChipField = 'market' | 'transaction' | 'propertyType' | 'price' | 'bedrooms' | 'parking' | 'purpose' | 'sort';

export interface CriteriaChip {
  readonly field: ChipField;
  readonly label: string;
  /** Whether the chip can be removed (the city and "for sale" cannot). */
  readonly removable: boolean;
}

export function priceRangeLabel(f: Pick<ListingFilters, 'minPrice' | 'maxPrice' | 'currency'>, t: TFunction, fmt: Formatters): string {
  const money = (v: string) => fmt.money(v, f.currency, { wholeUnits: true });
  if (f.minPrice && f.maxPrice) return `${money(f.minPrice)} – ${money(f.maxPrice)}`;
  if (f.minPrice) return t('listings.priceFrom', { value: money(f.minPrice) });
  if (f.maxPrice) return t('listings.priceUpTo', { value: money(f.maxPrice) });
  return '';
}

export function bedroomsLabel(f: Pick<ListingFilters, 'bedrooms' | 'roomRequest'>, t: TFunction): string {
  const list = f.bedrooms.map((b) => t(`listings.bedroomOption.${b}`)).join(', ');
  if (f.roomRequest?.convention === 'tr_plus') return t('assistant.chip.roomsTurkish', { text: f.roomRequest.text, list });
  if (f.roomRequest?.convention === 'bg_rooms') return t('assistant.chip.roomsBulgarian', { text: f.roomRequest.text, list });
  return t('assistant.chip.bedrooms', { list });
}

export function criteriaChips(f: ListingFilters, t: TFunction, fmt: Formatters): CriteriaChip[] {
  const chips: CriteriaChip[] = [
    { field: 'market', label: t(`markets.${f.market as 'sofia'}`), removable: false },
    { field: 'transaction', label: t('assistant.chip.forSale'), removable: false },
  ];
  if (f.propertyType) chips.push({ field: 'propertyType', label: t(`propertyType.${f.propertyType}`), removable: true });
  if (f.minPrice || f.maxPrice) chips.push({ field: 'price', label: priceRangeLabel(f, t, fmt), removable: true });
  if (f.bedrooms.length) chips.push({ field: 'bedrooms', label: bedroomsLabel(f, t), removable: true });
  if (f.purpose) chips.push({ field: 'purpose', label: t(`assistant.chip.purpose.${f.purpose}`), removable: true });
  if (f.parking !== 'any') chips.push({ field: 'parking', label: t(`assistant.chip.parking.${f.parking}`), removable: true });
  if (f.sort !== 'price_asc') chips.push({ field: 'sort', label: t(`listings.sortOption.${f.sort}`), removable: true });
  return chips;
}

/** The criteria with one chip's field cleared. */
export function withoutChip(f: ListingFilters, field: ChipField): ListingFilters {
  switch (field) {
    case 'propertyType':
      return { ...f, propertyType: undefined };
    case 'price':
      return { ...f, minPrice: undefined, maxPrice: undefined };
    case 'bedrooms':
      return { ...f, bedrooms: [], roomRequest: undefined };
    case 'purpose':
      return { ...f, purpose: undefined };
    case 'parking':
      return { ...f, parking: 'any' };
    case 'sort':
      return { ...f, sort: 'price_asc' };
    default:
      return f;
  }
}

/** Label for a ready-made answer to a question, written from its criteria. */
export function choiceLabel(patch: CriteriaPatch, base: ListingFilters, t: TFunction, fmt: Formatters): string {
  if (patch.bedrooms && patch.roomRequest) {
    const n = patch.bedrooms[0] ?? '0';
    return t('assistant.choice.rooms', { text: patch.roomRequest.text, bedrooms: t(`listings.bedroomOption.${n}`) });
  }
  if (patch.maxPrice) return t('assistant.choice.upper', { value: fmt.money(patch.maxPrice, patch.currency ?? base.currency, { wholeUnits: true }) });
  if (patch.minPrice) return t('assistant.choice.lower', { value: fmt.money(patch.minPrice, patch.currency ?? base.currency, { wholeUnits: true }) });
  return t('common.select');
}

function ref(item: { listing: Listing; position?: number }, t: TFunction): string {
  return item.position ? t('assistant.reply.ref', { position: item.position, title: item.listing.title }) : item.listing.title;
}

export interface ReplyContext {
  readonly t: TFunction;
  readonly fmt: Formatters;
  readonly criteria: ListingFilters;
  readonly results: readonly Listing[];
  readonly hasResultsBefore: boolean;
}

export function composeReply(outcomes: readonly Outcome[], c: ReplyContext): string {
  const { t } = c;
  const parts: string[] = [];
  for (const o of outcomes) {
    switch (o.kind) {
      case 'search': {
        const count = c.results.length;
        if (o.mode === 'new') {
          const chips = criteriaChips(c.criteria, t, c.fmt)
            .map((x) => x.label)
            .join(' · ');
          parts.push(t('assistant.reply.searchNew', { count, criteria: chips }));
        } else {
          const changes = o.changed.map((field) => changeLabel(field, c)).filter(Boolean).join(', ');
          parts.push(changes ? t('assistant.reply.searchRefine', { changes, count }) : t('assistant.reply.searchSame', { count }));
        }
        if (c.criteria.parking === 'preferred' && count) {
          const n = (s: string) => c.results.filter((l) => parkingStatus(l) === s).length;
          parts.push(t('assistant.reply.parkingPreferred', { confirmed: n('confirmed'), unknown: n('unknown'), none: n('none') }));
        }
        if (c.criteria.parking === 'required') parts.push(t('assistant.reply.parkingRequired'));
        if (!count) parts.push(t('assistant.reply.noResults'));
        break;
      }
      case 'sorted':
        if (o.order === 'metro_distance') {
          const withLocation = c.results.filter((l) => nearestMetro(l)).length;
          parts.push(t('assistant.reply.sortedMetro', { withLocation, count: c.results.length }));
          if (c.criteria.parking === 'preferred') parts.push(t('assistant.reply.sortedMetroParking'));
        } else parts.push(t('assistant.reply.sorted', { order: t(`listings.sortOption.${o.order}`) }));
        break;
      case 'selected':
        parts.push(t('assistant.reply.selected', { item: ref(o.item, t) }));
        break;
      case 'saved':
        parts.push(t(o.already ? 'assistant.reply.alreadySaved' : 'assistant.reply.saved', { item: ref(o.item, t) }));
        break;
      case 'compared':
        parts.push(t('assistant.reply.compared', { items: o.items.map((i) => ref(i, t)).join(t('assistant.reply.and')) }));
        break;
      case 'analyze':
        parts.push(t('assistant.reply.analyze', { item: ref(o.item, t) }));
        break;
      case 'explained':
        parts.push(t('assistant.reply.explained', { item: ref(o.item, t) }));
        break;
      case 'clarify':
        if (o.topic === 'which_result' && !c.hasResultsBefore) parts.push(t('assistant.clarify.noResultsYet'));
        else parts.push(t(`assistant.clarify.${o.topic}`));
        break;
    }
  }
  return parts.join(' ');
}

function changeLabel(field: keyof CriteriaPatch, c: ReplyContext): string {
  const { t, criteria: f } = c;
  switch (field) {
    case 'maxPrice':
      return f.maxPrice
        ? t('assistant.reply.changedMax', { value: c.fmt.money(f.maxPrice, f.currency, { wholeUnits: true }) })
        : t('assistant.reply.clearedMax');
    case 'minPrice':
      return f.minPrice
        ? t('assistant.reply.changedMin', { value: c.fmt.money(f.minPrice, f.currency, { wholeUnits: true }) })
        : t('assistant.reply.clearedMin');
    case 'parking':
      return t(`assistant.chip.parking.${f.parking}`);
    case 'bedrooms':
      return f.bedrooms.length ? bedroomsLabel(f, t) : t('assistant.reply.anyBedrooms');
    case 'propertyType':
      return f.propertyType ? t(`propertyType.${f.propertyType}`) : t('listings.anyType');
    case 'purpose':
      return f.purpose ? t(`assistant.chip.purpose.${f.purpose}`) : '';
    case 'market':
      return t(`markets.${f.market as 'sofia'}`);
    case 'currency':
      return f.currency;
    case 'roomRequest':
      return '';
  }
}
