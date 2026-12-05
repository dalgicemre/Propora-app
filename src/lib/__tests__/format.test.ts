import { D } from '@/lib/finance';

import {
  amountToInput,
  formatMoney,
  formatMultiple,
  formatPercent,
  fractionToPercentInput,
  parseLocaleNumber,
  percentInputToFraction,
} from '../format';

const nbsp = (s: string) => s.replace(/[  ]/g, ' ');

describe('format', () => {
  it('formats money in the currency minor unit', () => {
    expect(nbsp(formatMoney('1234.567', 'EUR', 'en-US'))).toBe('€1,234.57');
    expect(nbsp(formatMoney('1234.5', 'JPY', 'en-US'))).toBe('¥1,235');
    expect(nbsp(formatMoney(D('-2034.62'), 'EUR', 'en-US', { signed: true }))).toBe('-€2,034.62');
    expect(nbsp(formatMoney('250', 'EUR', 'en-US', { signed: true }))).toBe('+€250.00');
  });

  it('formats for Turkish users', () => {
    expect(nbsp(formatMoney('1234.5', 'TRY', 'tr-TR'))).toBe('1.234,50 ₺');
    // The sign after the amount, as Turkish listings write prices: "Aynı mahallede, 8.000 € daha uygun."
    expect(nbsp(formatMoney('8000', 'EUR', 'tr-TR', { wholeUnits: true }))).toBe('8.000 €');
    expect(nbsp(formatMoney(D('-2034.62'), 'EUR', 'tr', { signed: true }))).toBe('-2.034,62 €');
    expect(nbsp(formatMoney('1250000', 'EUR', 'tr-TR', { compact: true }))).toBe('1,3 Mn €');
  });

  it('formats compact headline figures', () => {
    expect(formatMoney('1250000', 'USD', 'en-US', { compact: true })).toBe('$1.3M');
  });

  it('formats percentages and multiples', () => {
    expect(formatPercent('0.0625', 'en-US')).toBe('6.25%');
    expect(formatPercent('-0.0279', 'en-US', 1, true)).toBe('-2.8%');
    expect(formatMultiple('1.2345', 'en-US')).toBe('1.23×');
  });

  it('parses locale-formatted numbers', () => {
    expect(parseLocaleNumber('1,234.56', 'en-US')).toBe('1234.56');
    expect(parseLocaleNumber('1.234,56', 'tr-TR')).toBe('1234.56');
    expect(parseLocaleNumber(' 250000 ', 'en-US')).toBe('250000');
    expect(parseLocaleNumber('12.', 'en-US')).toBe('12');
    expect(parseLocaleNumber('', 'en-US')).toBeNull();
    expect(parseLocaleNumber('abc', 'en-US')).toBeNull();
    expect(parseLocaleNumber('1.2.3', 'en-US')).toBeNull();
  });

  it('converts between percent inputs and fractions', () => {
    expect(percentInputToFraction('6.5', 'en-US')).toBe('0.065');
    expect(percentInputToFraction('6,5', 'tr-TR')).toBe('0.065');
    expect(fractionToPercentInput('0.065', 'en-US')).toBe('6.5');
    expect(fractionToPercentInput(undefined, 'en-US')).toBe('');
    expect(amountToInput('250000.5', 'en-US')).toBe('250000.5');
  });
});
