import { useMemo } from 'react';

import { formatMoney, formatMultiple, formatNumber, formatPercent, type MoneyFormatOptions } from '@/lib/format';
import type { Numeric } from '@/lib/finance';

import { useLocale } from './useLocale';

/** Formatting helpers bound to the user's locale. */
export function useFormat() {
  const locale = useLocale();
  return useMemo(
    () => ({
      locale,
      money: (amount: Numeric, currency: string, options?: MoneyFormatOptions) => formatMoney(amount, currency, locale, options),
      percent: (fraction: Numeric, decimals = 2, signed = false) => formatPercent(fraction, locale, decimals, signed),
      number: (value: Numeric, decimals = 0) => formatNumber(value, locale, decimals),
      multiple: (value: Numeric) => formatMultiple(value, locale),
      /** ISO date (YYYY-MM-DD) in the user's locale, read as a calendar date (no time zone shift). */
      date: (iso: string, style: 'medium' | 'short' = 'medium') => {
        const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
        try {
          return new Intl.DateTimeFormat(locale, { dateStyle: style, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
        } catch {
          return iso.slice(0, 10);
        }
      },
    }),
    [locale],
  );
}

export type Formatters = ReturnType<typeof useFormat>;
