import { convert, fxRateBetween, isCurrencyCode, minorUnits, roundMoney, type FxRate } from '../currency';
import { D, growthFactor, isFiniteNumeric, sum } from '../decimal';
import { expectClose, reasonOf, valueOf } from './helpers';

describe('decimal arithmetic', () => {
  it('has no binary floating point error', () => {
    expect(sum([0.1, 0.2]).equals(D('0.3'))).toBe(true);
    expect(0.1 + 0.2).not.toBe(0.3); // the problem decimal.js avoids
  });

  it('keeps cents exact when summing many small amounts', () => {
    const total = sum(Array.from({ length: 10_000 }, () => '0.01'));
    expect(total.toString()).toBe('100');
  });

  it('rejects non-finite values', () => {
    expect(isFiniteNumeric(Number.NaN)).toBe(false);
    expect(isFiniteNumeric(Infinity)).toBe(false);
    expect(isFiniteNumeric('')).toBe(false);
    expect(isFiniteNumeric('abc')).toBe(false);
    expect(isFiniteNumeric('12.5')).toBe(true);
    expect(() => D(Number.NaN)).toThrow(RangeError);
  });

  it('computes compound growth', () => {
    expectClose(growthFactor('0.03', 10), '1.343916379344122', 12);
    expectClose(growthFactor('-0.1', 2), '0.81', 20);
  });
});

describe('currency', () => {
  it('knows ISO 4217 minor units', () => {
    expect(minorUnits('EUR')).toBe(2);
    expect(minorUnits('TRY')).toBe(2);
    expect(minorUnits('JPY')).toBe(0);
    expect(minorUnits('KWD')).toBe(3);
    expect(minorUnits('jpy')).toBe(0);
  });

  it('rounds half away from zero in the minor unit', () => {
    expect(roundMoney('2.345', 'EUR').toString()).toBe('2.35');
    expect(roundMoney('-2.345', 'EUR').toString()).toBe('-2.35');
    expect(roundMoney('1234.5', 'JPY').toString()).toBe('1235');
    expect(roundMoney('1.2345', 'KWD').toString()).toBe('1.235');
  });

  it('validates currency codes', () => {
    expect(isCurrencyCode('USD')).toBe(true);
    expect(isCurrencyCode('usd')).toBe(false);
    expect(isCurrencyCode('US')).toBe(false);
  });

  const rates: FxRate[] = [{ base: 'EUR', quote: 'TRY', rate: '40', asOf: '2026-12-01', source: 'user' }];

  it('converts with direct and inverse quotes', () => {
    expectClose(valueOf(convert(100, 'EUR', 'TRY', rates)), 4000);
    expectClose(valueOf(convert(4000, 'TRY', 'EUR', rates)), 100);
    expectClose(valueOf(fxRateBetween('EUR', 'EUR', [])), 1);
  });

  it('never invents a missing exchange rate', () => {
    expect(reasonOf(convert(100, 'EUR', 'USD', rates))).toBe('missing_fx_rate');
  });

  it('ignores non-positive rates', () => {
    const bad: FxRate[] = [{ base: 'EUR', quote: 'USD', rate: 0, asOf: '2026-12-01', source: 'user' }];
    expect(reasonOf(fxRateBetween('EUR', 'USD', bad))).toBe('missing_fx_rate');
  });
});
