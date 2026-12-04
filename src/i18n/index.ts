/* eslint-disable import/no-named-as-default-member -- i18next's default export is the shared, configured instance. */
/**
 * Internationalization. English is the source language; every other
 * language must provide the same keys (enforced by the `Translation` type).
 */
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import { brand } from '@/brand';
import type { AppLanguage } from '@/stores/settings';

import { en } from './en';
import './types';
import { tr } from './tr';

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = ['en', 'tr'];

export function deviceLanguage(): AppLanguage {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(code) ? (code as AppLanguage) : 'en';
}

/** BCP 47 locale for number and date formatting, e.g. "tr-TR". */
export function deviceLocale(): string {
  return getLocales()[0]?.languageTag ?? 'en-US';
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, tr: { translation: tr } },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  // {{appName}} in any string is the white-label app name from brand.json.
  interpolation: { escapeValue: false, defaultVariables: { appName: brand.appName } },
  returnNull: false,
});

export function applyLanguage(language: AppLanguage | null): void {
  const next = language ?? deviceLanguage();
  if (i18n.language !== next) void i18n.changeLanguage(next);
}

export { i18n, useTranslation };
