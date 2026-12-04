import { brand } from '@/brand';
import { i18n } from '@/i18n';
import { en } from '@/i18n/en';
import { tr } from '@/i18n/tr';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }));

function strings(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  }
  return [];
}

describe('translations', () => {
  it.each([
    ['en', en],
    ['tr', tr],
  ])('%s never spells out the brand name (white-label)', (_, messages) => {
    const offenders = strings(messages).filter(([, s]) => s.includes(brand.appName));
    expect(offenders).toEqual([]);
  });

  it('fills {{appName}} from brand.json', () => {
    const text = i18n.t('privacy.storageGuest', { lng: 'en' });
    expect(text).toContain(brand.appName);
    expect(text).not.toContain('{{');
  });

  it('Turkish has every English key', () => {
    const keys = (m: unknown) => strings(m).map(([k]) => k.replace(/\[\d+\]/g, '[]'));
    const missing = [...new Set(keys(en))].filter((k) => !new Set(keys(tr)).has(k));
    expect(missing).toEqual([]);
  });
});
