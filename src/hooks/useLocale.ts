import { useMemo } from 'react';

import { deviceLocale, useTranslation } from '@/i18n';

/**
 * Locale used for numbers and dates. Follows the app language while keeping
 * the device region when they agree (e.g. "tr-TR"), so separators match what
 * the user expects.
 */
export function useLocale(): string {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const device = deviceLocale();
    return device.toLowerCase().startsWith(i18n.language) ? device : i18n.language;
  }, [i18n.language]);
}
