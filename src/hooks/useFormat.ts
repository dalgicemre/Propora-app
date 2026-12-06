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
      /** An instant (ISO date and time) in the user's locale and time zone: "6 Ara 2026 14:52". */
      dateTime: (iso: string) => {
        const at = new Date(iso);
        if (Number.isNaN(at.getTime())) return iso;
        try {
          return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(at);
        } catch {
          return iso;
        }
      },
    }),
    [locale],
  );
}

export type Formatters = ReturnType<typeof useFormat>;
