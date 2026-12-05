/**
 * The words for "Benzerlerini bul" lines and for the one widening offered
 * when a search runs out: "Aynı mahallede, 8.000 € daha uygun.", "Üst sınırı
 * 165.000 € yap". Every number comes from the listings and the search.
 */
import type { TFunction } from 'i18next';

import { distanceLabel } from '@/features/listings/metro/useMetroLabel';
import type { Formatters } from '@/hooks/useFormat';

import type { ExpansionOffer } from './expansion';
import { layoutLabel, type Lang } from './presentation';
import type { SimilarDifference, SimilarHome, SimilarPlace } from './similar';

function placeText(p: SimilarPlace, t: TFunction, fmt: Formatters): string {
  if (p.kind === 'distance') return t('discover.similar.place.distance', { distance: distanceLabel(p.meters, fmt) });
  return t(`discover.similar.place.${p.kind}`);
}

function differenceText(d: SimilarDifference, t: TFunction, fmt: Formatters): string {
  const money = (amount: string, currency: string) => fmt.money(amount, currency, { wholeUnits: true });
  switch (d.kind) {
    case 'cheaper':
      return d.smallerSqm
        ? t('discover.similar.diff.cheaperSmaller', { amount: money(d.amount, d.currency), sqm: fmt.number(d.smallerSqm) })
        : t('discover.similar.diff.cheaper', { amount: money(d.amount, d.currency) });
    case 'larger':
      return d.pricier
        ? t('discover.similar.diff.largerPricier', { sqm: fmt.number(d.sqm), amount: money(d.pricier, d.currency) })
        : t('discover.similar.diff.larger', { sqm: fmt.number(d.sqm) });
    case 'bedrooms':
      return d.delta > 0
        ? t('discover.similar.diff.moreBedrooms', { count: d.delta })
        : t('discover.similar.diff.fewerBedrooms', { count: -d.delta });
    case 'pricier':
      return t('discover.similar.diff.pricier', { amount: money(d.amount, d.currency) });
    case 'smaller':
      return t('discover.similar.diff.smaller', { sqm: fmt.number(d.sqm) });
    case 'parking':
    case 'alike':
      return t(`discover.similar.diff.${d.kind}`);
  }
}

/** "Aynı mahallede, 8.000 € daha uygun." */
export function similarLine(home: SimilarHome, t: TFunction, fmt: Formatters): string {
  return t('discover.similar.line', { place: placeText(home.place, t, fmt), difference: differenceText(home.difference, t, fmt) });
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
