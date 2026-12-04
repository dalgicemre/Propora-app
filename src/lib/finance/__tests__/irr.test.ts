import { D } from '../decimal';
import { annualizeRate, irr, npv, solveRate, xirr, xnpv } from '../irr';
import { expectClose, reasonOf, valueOf } from './helpers';

describe('npv', () => {
  it('discounts regular cash flows (first flow undiscounted)', () => {
    expectClose(npv('0.1', [-1000, 500, 500, 500]), '243.4259954921', 9);
  });

  it('equals the plain sum at a zero rate', () => {
    expect(npv(0, [-100, 30, 40, 50]).toString()).toBe('20');
  });

  it('rejects rates at or below -100%', () => {
    expect(() => npv(-1, [-100, 110])).toThrow(RangeError);
  });
});

describe('irr', () => {
  it('solves a one-period investment exactly', () => {
    expectClose(valueOf(irr([-100, 110])), '0.1', 10);
  });

  it('matches the spreadsheet reference for uneven flows', () => {
    const rate = valueOf(irr([-1000, 300, 400, 500]));
    expectClose(rate, '0.0889633947', 9);
    expectClose(npv(rate, [-1000, 300, 400, 500]), 0, 6);
  });

  it('handles negative returns', () => {
    const rate = valueOf(irr([-1000, 200, 200, 200]));
    expectClose(rate, '-0.2176272173', 9);
    expectClose(npv(rate, [-1000, 200, 200, 200]), 0, 6);
  });

  it('handles very high returns', () => {
    expectClose(valueOf(irr([-1, 50])), 49, 8);
  });

  it('handles long monthly series without overflow', () => {
    const flows = [-100_000, ...Array.from({ length: 360 }, () => 600)];
    const rate = valueOf(irr(flows));
    expectClose(npv(rate, flows), 0, 4);
    expectClose(annualizeRate(rate, 12), D(1).plus(rate).pow(12).minus(1), 20);
  });

  it('is unavailable when cash flows never change sign', () => {
    expect(reasonOf(irr([100, 200, 300]))).toBe('no_sign_change');
    expect(reasonOf(irr([-100, -50]))).toBe('no_sign_change');
    expect(reasonOf(irr([-100, 0, 0, 0]))).toBe('no_sign_change');
    expect(reasonOf(irr([0, 0]))).toBe('no_sign_change');
  });

  it('is unavailable (not guessed) when several rates solve the equation', () => {
    // -100 + 230/(1+r) - 132/(1+r)^2 = 0 at r = 10% and r = 20%.
    const result = irr([-100, 230, -132]);
    expect(reasonOf(result)).toBe('multiple_solutions');
  });

  it('returns a unique root for non-conventional flows and flags them', () => {
    const result = irr([-1000, 600, -100, 800]);
    const rate = valueOf(result);
    expectClose(npv(rate, [-1000, 600, -100, 800]), 0, 6);
    expect(result.ok && result.notes).toContain('non_conventional_cash_flows');
  });

  it('requires at least two cash flows', () => {
    expect(reasonOf(irr([-100]))).toBe('missing_input');
  });

  it('reports when no rate within the search range exists', () => {
    // Needs a return above +10,000% per period.
    expect(reasonOf(irr([-1, 1_000_000]))).toBe('no_solution');
  });

  it('rejects invalid timing', () => {
    expect(reasonOf(solveRate([{ t: -1, amount: -1 }, { t: 1, amount: 2 }]))).toBe('invalid_input');
  });
});

describe('xirr / xnpv (irregular cash flows)', () => {
  // Reference example used by common spreadsheet documentation.
  const flows = [
    { date: '2008-01-01', amount: -10_000 },
    { date: '2008-03-01', amount: 2_750 },
    { date: '2008-10-30', amount: 4_250 },
    { date: '2009-02-15', amount: 3_250 },
    { date: '2009-04-01', amount: 2_750 },
  ];

  it('matches the reference XIRR', () => {
    expectClose(valueOf(xirr(flows)), '0.373362535', 8);
  });

  it('matches the reference XNPV', () => {
    expectClose(valueOf(xnpv('0.09', flows)), '2086.647602', 5);
  });

  it('is order independent', () => {
    expectClose(valueOf(xirr([...flows].reverse())), '0.373362535', 8);
  });

  it('accepts Date objects', () => {
    const dated = flows.map((f) => ({ date: new Date(`${f.date}T00:00:00Z`), amount: f.amount }));
    expectClose(valueOf(xirr(dated)), '0.373362535', 8);
  });

  it('rejects invalid dates', () => {
    expect(reasonOf(xirr([{ date: 'not-a-date', amount: -1 }, { date: '2020-01-01', amount: 2 }]))).toBe(
      'invalid_input',
    );
    expect(reasonOf(xnpv('0.1', [{ date: 'nope', amount: 1 }]))).toBe('invalid_input');
  });
});
