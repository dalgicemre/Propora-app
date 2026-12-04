import { useMemo } from 'react';

import { COUNTRIES, CURRENCIES, countryName, currencyName, flag } from '@/domain/reference';

import { useLocale } from './useLocale';

/** Countries as picker options, localized and sorted by name. */
export function useCountryOptions() {
  const locale = useLocale();
  return useMemo(
    () =>
      COUNTRIES.map((c) => ({ value: c.code, label: countryName(c.code, locale), leading: flag(c.code) })).sort((a, b) =>
        a.label.localeCompare(b.label, locale),
      ),
    [locale],
  );
}

export function useCurrencyOptions() {
  const locale = useLocale();
  return useMemo(() => CURRENCIES.map((c) => ({ value: c, label: c, detail: currencyName(c, locale) })), [locale]);
}
