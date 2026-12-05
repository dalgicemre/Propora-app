/**
 * The words for "Benzerlerini bul" lines, card details and the one widening
 * offered when a search runs out: "Aynı bina · bir kat aşağıda", "Üst sınırı
 * 165.000 € yap". Every number comes from the listings and the search.
 */
import type { TFunction } from 'i18next';

import { distanceLabel } from '@/features/listings/metro/useMetroLabel';
import type { Formatters } from '@/hooks/useFormat';

import type { ListingFilters } from '@/features/listings/types';

import type { ExpansionOffer } from './expansion';
import { layoutLabel, preferenceChips, type CardDetail, type Lang } from './presentation';
import type { SimilarFact, SimilarHome, SimilarPlace } from './similar';

function placeText(p: SimilarPlace, t: TFunction, fmt: Formatters): string[] {
  switch (p.kind) {
    case 'same_building': {
      const parts: string[] = [t('discover.similar.place.same_building')];
      if (p.floorDelta === 0) parts.push(t('discover.similar.floor.same'));
      else if (p.floorDelta !== undefined && p.floorDelta < 0) parts.push(t('discover.similar.floor.down', { count: -p.floorDelta }));
      else if (p.floorDelta !== undefined) parts.push(t('discover.similar.floor.up', { count: p.floorDelta }));
      return parts;
    }
    case 'distance':
      return [t('discover.similar.place.distance', { distance: distanceLabel(p.meters, fmt) })];
    default:
      return [t(`discover.similar.place.${p.kind}`)];
  }
}

function factText(f: SimilarFact, t: TFunction, fmt: Formatters): string {
  const money = (amount: string, currency: string) => fmt.money(amount, currency, { wholeUnits: true });
  switch (f.kind) {
    case 'larger':
    case 'smaller':
      return t(`discover.similar.diff.${f.kind}`, { sqm: fmt.number(f.sqm) });
    case 'cheaper':
    case 'pricier':
      return t(`discover.similar.diff.${f.kind}`, { amount: money(f.amount, f.currency) });
    case 'bedrooms':
      return f.delta > 0 ? t('discover.similar.diff.moreBedrooms', { count: f.delta }) : t('discover.similar.diff.fewerBedrooms', { count: -f.delta });
    case 'parking':
      return t('discover.similar.diff.parking');
    case 'commission':
      return t(`discover.similar.diff.commission_${f.commission}`);
    case 'alike':
      return t(f.same ? 'discover.similar.diff.same' : 'discover.similar.diff.alike');
  }
}

/** "Aynı bina · bir kat aşağıda · alıcı komisyonu var", "Aynı mahalle · 8 m² daha geniş · 6.000 € daha uygun". */
export function similarLine(home: SimilarHome, t: TFunction, fmt: Formatters): string {
  return [...placeText(home.place, t, fmt), ...home.facts.map((f) => factText(f, t, fmt))].join(' · ');
}

/** "Üst sınırı 165.000 € yap" */
export function expansionLabel(offer: ExpansionOffer, t: TFunction, fmt: Formatters, lang: Lang): string {
  const e = offer.expansion;
  switch (e.kind) {
    case 'raise_max':
      return t('discover.expand.raise_max', { value: fmt.money(e.maxPrice, e.currency, { wholeUnits: true }) });
    case 'add_layout':
      return t('discover.expand.add_layout', { layout: e.bedrooms === '4+' ? layoutLabel(4, lang) : layoutLabel(Number(e.bedrooms), lang) });
    default:
      return t(`discover.expand.${e.kind}`);
  }
}

/** "Kaynağa göre alıcıdan komisyon alınmıyor", "Daireye ait çatı terası", "Güney cepheli salon". */
export function cardDetailText(d: CardDetail, t: TFunction): string {
  switch (d.kind) {
    case 'commission':
      return t(`discover.detail.commission_${d.commission}`);
    case 'terrace':
      return t(`discover.detail.${d.terrace}`);
    case 'parking':
      return t(`discover.detail.parking_${d.parking}`);
    case 'facing':
      return t(d.part === 'living_room' ? 'discover.detail.facingLivingRoom' : 'discover.detail.facing', { direction: t(`discover.direction.${d.direction}`) });
    case 'top_floor':
      return t('discover.detail.top_floor');
  }
}

/** The criterion a widening would relax, as the user set it: "Üst bütçe (150.000 €)", "Oda sayısı (2+1)". */
export function constraintLabel(offer: ExpansionOffer, criteria: ListingFilters, t: TFunction, fmt: Formatters, lang: Lang): string {
  switch (offer.expansion.kind) {
    case 'raise_max':
      return t('discover.constraint.raise_max', { value: criteria.maxPrice ? fmt.money(criteria.maxPrice, criteria.currency, { wholeUnits: true }) : '' });
    case 'add_layout':
      return t('discover.constraint.add_layout', { value: preferenceChips(criteria, lang).find((c) => c.field === 'bedrooms')?.label ?? '' });
    default:
      return t(`discover.constraint.${offer.expansion.kind}`);
  }
}
