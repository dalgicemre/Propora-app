import { D } from '../decimal';
import {
  breakEvenOccupancy,
  capitalizationRate,
  cashOnCashReturn,
  debtServiceCoverageRatio,
  effectiveRentalIncome,
  equityMultiple,
  grossRentalYield,
  loanToValue,
  netOperatingIncome,
  netRentalYield,
  paybackPeriodYears,
  preTaxCashFlow,
  pricePerSquareMeter,
  returnOnEquity,
  safeRatio,
} from '../metrics';
import { expectClose, reasonOf, valueOf } from './helpers';

describe('yield and income metrics', () => {
  it('gross rental yield = annual scheduled rent / purchase price', () => {
    expectClose(valueOf(grossRentalYield(12_000, 200_000)), '0.06', 20);
    expect(reasonOf(grossRentalYield(12_000, 0))).toBe('non_positive_denominator');
  });

  it('effective rental income applies vacancy', () => {
    expect(effectiveRentalIncome(12_000, '0.05').toString()).toBe('11400');
    expect(effectiveRentalIncome(12_000, 1).isZero()).toBe(true);
  });

  it('NOI = effective rent + other income − operating expenses', () => {
    expect(netOperatingIncome(11_400, 600, 2_912).toString()).toBe('9088');
    expect(netOperatingIncome(1_000, 0, 5_000).toString()).toBe('-4000');
  });

  it('net yield and cap rate use different denominators', () => {
    expectClose(valueOf(netRentalYield(8_488, 221_500)), '0.0383205417607', 12);
    expectClose(valueOf(capitalizationRate(8_488, 200_000)), '0.04244', 20);
  });
});

describe('leverage and cash metrics', () => {
  it('pre-tax cash flow deducts debt service and reserves', () => {
    expect(preTaxCashFlow(10_000, 6_000, 500).toString()).toBe('3500');
  });

  it('cash-on-cash return', () => {
    expectClose(valueOf(cashOnCashReturn(3_500, 70_000)), '0.05', 20);
    expect(reasonOf(cashOnCashReturn(3_500, 0))).toBe('non_positive_denominator');
    expect(reasonOf(cashOnCashReturn(3_500, -5))).toBe('non_positive_denominator');
  });

  it('loan-to-value', () => {
    expectClose(valueOf(loanToValue(150_000, 200_000)), '0.75', 20);
  });

  it('DSCR is unavailable without debt', () => {
    expectClose(valueOf(debtServiceCoverageRatio(12_000, 10_000)), '1.2', 20);
    expect(reasonOf(debtServiceCoverageRatio(12_000, 0))).toBe('no_debt');
  });

  it('return on equity requires positive equity', () => {
    expectClose(valueOf(returnOnEquity(5_000, 100_000)), '0.05', 20);
    expect(reasonOf(returnOnEquity(5_000, -10))).toBe('non_positive_denominator');
  });
});

describe('payback period', () => {
  it('is finite only when NOI is positive', () => {
    expectClose(valueOf(paybackPeriodYears(221_500, 8_488)), '26.0956644674835', 12);
    expect(reasonOf(paybackPeriodYears(221_500, 0))).toBe('non_positive_noi');
    expect(reasonOf(paybackPeriodYears(221_500, -100))).toBe('non_positive_noi');
  });
});

describe('price per square meter', () => {
  it('divides by area', () => {
    expect(valueOf(pricePerSquareMeter(200_000, 80)).toString()).toBe('2500');
    expect(reasonOf(pricePerSquareMeter(200_000, 0))).toBe('non_positive_denominator');
  });
});

describe('break-even occupancy', () => {
  const base = {
    scheduledRent: 12_000,
    otherIncome: 0,
    fixedExpenses: 2_000,
    variableExpenseRate: '0.08',
    annualDebtService: 0,
    capexAndReserves: 0,
  };

  it('solves for the occupancy at which cash flow is zero', () => {
    const o = valueOf(breakEvenOccupancy(base));
    expectClose(o, '0.181159420289855', 14);
    // Verify: collected rent net of variable costs exactly covers fixed costs.
    expectClose(o.times(12_000).times(D(1).minus('0.08')).minus(2_000), 0, 20);
  });

  it('can exceed 100% when the property cannot break even', () => {
    const o = valueOf(breakEvenOccupancy({ ...base, annualDebtService: '10522.620747143641' }));
    expectClose(o, '1.134295357531127', 12);
  });

  it('is zero when other income alone covers all costs', () => {
    expect(valueOf(breakEvenOccupancy({ ...base, otherIncome: 5_000 })).isZero()).toBe(true);
  });

  it('is unavailable without rent', () => {
    expect(reasonOf(breakEvenOccupancy({ ...base, scheduledRent: 0 }))).toBe('non_positive_denominator');
  });
});

describe('equity multiple', () => {
  it('= cash returned / cash invested', () => {
    expectClose(valueOf(equityMultiple([-100_000, 5_000, 5_000, 120_000])), '1.3', 20);
  });

  it('counts negative annual cash flows as additional equity', () => {
    expectClose(valueOf(equityMultiple([-100, -50, 300])), 2, 20);
  });

  it('is unavailable when nothing was invested', () => {
    expect(reasonOf(equityMultiple([0, 10, 10]))).toBe('non_positive_denominator');
  });
});

describe('safe ratio', () => {
  it('reports zero denominators', () => {
    expect(reasonOf(safeRatio(1, 0))).toBe('zero_denominator');
    expect(valueOf(safeRatio(-1, 4)).toString()).toBe('-0.25');
  });
});
