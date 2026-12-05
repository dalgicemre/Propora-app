/**
 * Static reference lists. Names are localized at runtime with
 * Intl.DisplayNames when the platform supports it; English names are the
 * fallback. No market data lives here.
 */
export const CURRENCIES = [
  'EUR', 'USD', 'GBP', 'TRY', 'AED', 'CHF', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR',
  'JPY', 'CNY', 'HKD', 'SGD', 'AUD', 'NZD', 'CAD', 'SEK', 'NOK', 'DKK', 'PLN',
  'CZK', 'HUF', 'RON', 'BGN', 'GEL', 'AZN', 'ILS', 'EGP', 'MAD', 'ZAR', 'INR',
  'THB', 'MYR', 'IDR', 'MXN', 'BRL',
] as const;

/** ISO 3166-1 alpha-2 codes with English names, ordered by name. */
export const COUNTRIES: readonly { code: string; name: string; currency: string }[] = [
  { code: 'AL', name: 'Albania', currency: 'ALL' },
  { code: 'AU', name: 'Australia', currency: 'AUD' },
  { code: 'AT', name: 'Austria', currency: 'EUR' },
  { code: 'AZ', name: 'Azerbaijan', currency: 'AZN' },
  { code: 'BH', name: 'Bahrain', currency: 'BHD' },
  { code: 'BE', name: 'Belgium', currency: 'EUR' },
  { code: 'BR', name: 'Brazil', currency: 'BRL' },
  { code: 'BG', name: 'Bulgaria', currency: 'EUR' }, // euro since 1 January 2026
  { code: 'CA', name: 'Canada', currency: 'CAD' },
  { code: 'CN', name: 'China', currency: 'CNY' },
  { code: 'HR', name: 'Croatia', currency: 'EUR' },
  { code: 'CY', name: 'Cyprus', currency: 'EUR' },
  { code: 'CZ', name: 'Czechia', currency: 'CZK' },
  { code: 'DK', name: 'Denmark', currency: 'DKK' },
  { code: 'EG', name: 'Egypt', currency: 'EGP' },
  { code: 'EE', name: 'Estonia', currency: 'EUR' },
  { code: 'FI', name: 'Finland', currency: 'EUR' },
  { code: 'FR', name: 'France', currency: 'EUR' },
  { code: 'GE', name: 'Georgia', currency: 'GEL' },
  { code: 'DE', name: 'Germany', currency: 'EUR' },
  { code: 'GR', name: 'Greece', currency: 'EUR' },
  { code: 'HK', name: 'Hong Kong', currency: 'HKD' },
  { code: 'HU', name: 'Hungary', currency: 'HUF' },
  { code: 'IN', name: 'India', currency: 'INR' },
  { code: 'ID', name: 'Indonesia', currency: 'IDR' },
  { code: 'IE', name: 'Ireland', currency: 'EUR' },
  { code: 'IL', name: 'Israel', currency: 'ILS' },
  { code: 'IT', name: 'Italy', currency: 'EUR' },
  { code: 'JP', name: 'Japan', currency: 'JPY' },
  { code: 'KZ', name: 'Kazakhstan', currency: 'KZT' },
  { code: 'KW', name: 'Kuwait', currency: 'KWD' },
  { code: 'LV', name: 'Latvia', currency: 'EUR' },
  { code: 'LT', name: 'Lithuania', currency: 'EUR' },
  { code: 'LU', name: 'Luxembourg', currency: 'EUR' },
  { code: 'MY', name: 'Malaysia', currency: 'MYR' },
  { code: 'MT', name: 'Malta', currency: 'EUR' },
  { code: 'MX', name: 'Mexico', currency: 'MXN' },
  { code: 'ME', name: 'Montenegro', currency: 'EUR' },
  { code: 'MA', name: 'Morocco', currency: 'MAD' },
  { code: 'NL', name: 'Netherlands', currency: 'EUR' },
  { code: 'NZ', name: 'New Zealand', currency: 'NZD' },
  { code: 'NO', name: 'Norway', currency: 'NOK' },
  { code: 'OM', name: 'Oman', currency: 'OMR' },
  { code: 'PL', name: 'Poland', currency: 'PLN' },
  { code: 'PT', name: 'Portugal', currency: 'EUR' },
  { code: 'QA', name: 'Qatar', currency: 'QAR' },
  { code: 'RO', name: 'Romania', currency: 'RON' },
  { code: 'SA', name: 'Saudi Arabia', currency: 'SAR' },
  { code: 'RS', name: 'Serbia', currency: 'RSD' },
  { code: 'SG', name: 'Singapore', currency: 'SGD' },
  { code: 'SK', name: 'Slovakia', currency: 'EUR' },
  { code: 'SI', name: 'Slovenia', currency: 'EUR' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR' },
  { code: 'ES', name: 'Spain', currency: 'EUR' },
  { code: 'SE', name: 'Sweden', currency: 'SEK' },
  { code: 'CH', name: 'Switzerland', currency: 'CHF' },
  { code: 'TH', name: 'Thailand', currency: 'THB' },
  { code: 'TR', name: 'Türkiye', currency: 'TRY' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP' },
  { code: 'US', name: 'United States', currency: 'USD' },
];

function displayNames(locale: string, type: 'region' | 'currency'): Intl.DisplayNames | null {
  try {
    return typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([locale], { type }) : null;
  } catch {
    return null;
  }
}

export function countryName(code: string | undefined, locale: string): string {
  if (!code) return '';
  return displayNames(locale, 'region')?.of(code) ?? COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

export function currencyName(code: string, locale: string): string {
  return displayNames(locale, 'currency')?.of(code) ?? code;
}

export function defaultCurrencyForCountry(code: string | undefined): string | undefined {
  return COUNTRIES.find((c) => c.code === code)?.currency;
}

/** Emoji flag from an ISO 3166-1 alpha-2 code. */
export function flag(code: string | undefined): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
