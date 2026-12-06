/**
 * The asking price in words for a card, a row or a report: the amount when
 * the listing states one; otherwise where it is, never an estimate.
 */
import type { TFunction } from 'i18next';

import type { Formatters } from '@/hooks/useFormat';

import { askingPrice, type ListingPart } from './types';

export function askingPriceText(
  l: { readonly price?: string; readonly currency?: string; readonly withheld?: readonly ListingPart[] },
  fmt: Pick<Formatters, 'money'>,
  t: TFunction,
): string {
  const asking = askingPrice(l);
  if (asking) return fmt.money(asking.amount, asking.currency, { wholeUnits: true });
  return t(l.withheld?.includes('price') ? 'listings.price.atSource' : 'listings.price.notStated');
}
