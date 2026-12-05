/**
 * The assistant's words. Every reply is composed here from the outcome of a
 * plan and the app's own numbers (result counts, prices, positions), in the
 * user's language. The AI model never writes the reply, so it can never put
 * a price, link or return on screen that the app did not compute.
 */
import type { TFunction } from 'i18next';

import { parkingStatus } from '@/features/listings/filter';
import { nearestMetro } from '@/features/listings/metro/distance';
import { placeLine, placeName, type SearchPlace } from '@/features/listings/places';
import type { Listing, ListingFilters } from '@/features/listings/types';
import type { Formatters } from '@/hooks/useFormat';
import { deviceLocale, i18n } from '@/i18n';

import type { Outcome } from './execute';
import type { ClarifyTopic, CriteriaPatch } from './plan';

export function bedroomsLabel(f: Pick<ListingFilters, 'bedrooms' | 'roomRequest'>, t: TFunction): string {
  const list = f.bedrooms.map((b) => t(`listings.bedroomOption.${b}`)).join(', ');
  if (f.roomRequest?.convention === 'tr_plus') return t('assistant.chip.roomsTurkish', { text: f.roomRequest.text, list });
  if (f.roomRequest?.convention === 'bg_rooms') return t('assistant.chip.roomsBulgarian', { text: f.roomRequest.text, list });
  return t('assistant.chip.bedrooms', { list });
}

const lang = () => (i18n.language === 'tr' ? 'tr' : 'en');

/** "Lizbon, Portekiz": a place in the user's language. */
export function placeText(place: SearchPlace): string {
  return placeLine(place, lang(), deviceLocale());
}

/** Label for a ready-made answer to a question, written from its criteria. */
export function choiceLabel(patch: CriteriaPatch, base: ListingFilters, t: TFunction, fmt: Formatters, topic?: ClarifyTopic): string {
  if (topic === 'city' && patch.place) return placeName(patch.place, lang(), deviceLocale());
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
  /** No source covers the searched place, so an empty list is not "nothing matches". */
  readonly noSource?: boolean;
}

export function composeReply(outcomes: readonly Outcome[], c: ReplyContext): string {
  const { t } = c;
  const parts: string[] = [];
  for (const o of outcomes) {
    switch (o.kind) {
      case 'search': {
        const count = c.results.length;
        if (c.noSource) {
          parts.push(t('assistant.reply.noSource', { place: placeName(c.criteria.place, lang(), deviceLocale()) }));
          break;
        }
        // A new search is shown as chips right above the reply, so the reply does not list it again.
        if (o.mode === 'new') parts.push(t('assistant.reply.searchNew', { count }));
        else {
          const changes = o.changed.map((field) => changeLabel(field, c)).filter(Boolean).join(', ');
          parts.push(changes ? t('assistant.reply.searchRefine', { changes, count }) : t('assistant.reply.searchSame', { count }));
        }
        if (c.criteria.parking === 'preferred' && count) {
          const n = (s: string) => c.results.filter((l) => parkingStatus(l) === s).length;
          const confirmed = n('confirmed');
          const unknown = n('unknown');
          const none = n('none');
          // Only the groups that hold listings are named: "Hiçbirinde otopark bilgisi yok", not three counts with zeros.
          if (unknown === count) parts.push(t('assistant.reply.parkingAllUnknown'));
          else parts.push(t('assistant.reply.parkingPreferred', { confirmed, unknown, none }));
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
    case 'place':
      return placeText(f.place);
    case 'currency':
      return f.currency;
    case 'roomRequest':
      return '';
  }
}
