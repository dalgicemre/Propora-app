import { D, type FxRate } from '@/lib/finance';

import {
  latestValuation,
  paymentsMade,
  summarizePortfolio,
  transactionTotals,
  upcomingItems,
  valueHistory,
} from '../portfolio';
import type { Property, Transaction, Valuation } from '../types';

const now = '2026-12-04T00:00:00Z';
const base = { purchasePriceKind: 'transaction', ownershipShare: '1', createdAt: now, updatedAt: now } as const;

const lisbon: Property = {
  ...base,
  id: 'p1',
  name: 'Lisbon flat',
  type: 'apartment',
  country: 'PT',
  currency: 'EUR',
  purchaseDate: '2024-03-15',
  purchasePrice: '300000',
  acquisitionCosts: '20000',
  occupancy: 'let',
  monthlyRent: '1500',
  monthlyOperatingExpenses: '300',
  rentDueDay: 1,
  mortgage: { originalPrincipal: '200000', annualRate: '0.06', termYears: 30, startDate: '2024-04-01', rateType: 'fixed' },
};

const istanbul: Property = {
  ...base,
  id: 'p2',
  name: 'Istanbul office',
  type: 'office',
  country: 'TR',
  currency: 'TRY',
  purchaseDate: '2025-06-01',
  purchasePrice: '8000000',
  ownershipShare: '0.5',
  occupancy: 'vacant',
};

const home: Property = { ...base, id: 'p3', name: 'Home', type: 'house', country: 'DE', currency: 'EUR', purchasePrice: '500000', occupancy: 'owner_occupied' };

const valuations: Valuation[] = [
  { id: 'v1', propertyId: 'p1', value: '320000', currency: 'EUR', kind: 'appraisal', valuedOn: '2025-03-01', createdAt: now },
  { id: 'v2', propertyId: 'p1', value: '330000', currency: 'EUR', kind: 'owner_estimate', valuedOn: '2026-06-01', createdAt: now },
  { id: 'v3', propertyId: 'p1', value: '999999', currency: 'EUR', kind: 'owner_estimate', valuedOn: '2027-01-01', createdAt: now },
];

const fx: FxRate[] = [{ base: 'EUR', quote: 'TRY', rate: '40', asOf: '2026-12-01', source: 'user' }];

describe('paymentsMade', () => {
  it('counts whole monthly payments', () => {
    expect(paymentsMade('2024-04-01', '2026-12-04')).toBe(32);
    expect(paymentsMade('2024-04-15', '2024-05-14')).toBe(0);
    expect(paymentsMade('2024-04-15', '2024-05-15')).toBe(1);
    expect(paymentsMade('2030-01-01', '2026-12-04')).toBe(0);
  });
});

describe('latestValuation', () => {
  it('keeps history and picks the latest on or before a date', () => {
    expect(latestValuation(valuations, 'p1', '2026-12-04')!.id).toBe('v2');
    expect(latestValuation(valuations, 'p1', '2025-12-31')!.id).toBe('v1');
    expect(latestValuation(valuations, 'p1', '2024-01-01')).toBeUndefined();
  });
});

describe('summarizePortfolio', () => {
  const summary = summarizePortfolio({
    properties: [lisbon, istanbul, home],
    valuations,
    fxRates: fx,
    reportingCurrency: 'EUR',
    today: '2026-12-04',
  });

  it('values properties from their latest valuation, ignoring future entries', () => {
    const p1 = summary.positions[0]!;
    expect(p1.marketValue.toString()).toBe('330000');
    expect(p1.valueBasis).toBe('valuation');
    expect(p1.unrealizedGain.toString()).toBe('30000');
  });

  it('applies ownership share and converts with the supplied rate', () => {
    const p2 = summary.positions[1]!;
    expect(p2.marketValue.toString()).toBe('4000000');
    // 4,000,000 TRY / 40 = 100,000 EUR; total = 330,000 + 100,000 + 500,000
    expect(summary.totalMarketValue.toString()).toBe('930000');
    expect(summary.byCurrency.map((a) => a.key)).toEqual(['EUR', 'TRY']);
  });

  it('computes the outstanding mortgage balance from the schedule', () => {
    const p1 = summary.positions[0]!;
    // Closed form: B_32 = P(1+r)^32 − M((1+r)^32 − 1)/r = 193,109.39
    expect(p1.loanBalance.toFixed(2)).toBe('193109.39');
    expect(p1.monthlyDebtService.toFixed(2)).toBe('1199.10');
    expect(summary.totalEquity.toFixed(2)).toBe(D(930000).minus(p1.loanBalance).toFixed(2));
  });

  it('computes income, cash flow and yields from records', () => {
    expect(summary.monthlyRentalIncome.toString()).toBe('1500');
    expect(summary.monthlyNetCashFlow.toFixed(2)).toBe('0.90');
    expect(summary.annualNoi.toString()).toBe('14400');
    // Gross yield = 18,000 / (300,000 + 100,000 + 500,000)
    expect(summary.grossYield.ok && summary.grossYield.value.toFixed(6)).toBe('0.020000');
  });

  it('excludes owner-occupied homes from occupancy', () => {
    expect(summary.occupancy.ok && summary.occupancy.value.toString()).toBe('0.5');
  });

  it('reports currencies it cannot convert instead of guessing', () => {
    const noFx = summarizePortfolio({ properties: [lisbon, istanbul], valuations, fxRates: [], reportingCurrency: 'EUR', today: '2026-12-04' });
    expect(noFx.unconvertedCurrencies).toEqual(['TRY']);
    expect(noFx.totalMarketValue.toString()).toBe('330000');
    expect(noFx.includesPurchasePriceBasis).toBe(true);
  });

  it('handles an empty portfolio', () => {
    const empty = summarizePortfolio({ properties: [], valuations: [], fxRates: [], reportingCurrency: 'USD', today: '2026-12-04' });
    expect(empty.totalMarketValue.isZero()).toBe(true);
    expect(empty.grossYield.ok).toBe(false);
    expect(empty.loanToValue.ok).toBe(false);
    expect(empty.occupancy.ok).toBe(false);
  });
});

describe('valueHistory', () => {
  it('produces a point per purchase and valuation date', () => {
    const points = valueHistory({ properties: [lisbon], valuations, fxRates: [], reportingCurrency: 'EUR', today: '2026-12-04' });
    expect(points.map((p) => [p.date, p.value.toString()])).toEqual([
      ['2024-03-15', '300000'],
      ['2025-03-01', '320000'],
      ['2026-06-01', '330000'],
      ['2026-12-04', '330000'],
    ]);
  });
});

describe('upcomingItems', () => {
  it('lists the next rent and mortgage dates', () => {
    const summary = summarizePortfolio({ properties: [lisbon], valuations, fxRates: [], reportingCurrency: 'EUR', today: '2026-12-04' });
    const items = upcomingItems(summary.positions, '2026-12-04');
    expect(items.map((i) => [i.kind, i.dueOn])).toEqual([
      ['rent_due', '2027-01-01'],
      ['mortgage_payment', '2027-01-01'],
    ]);
  });
});

describe('transactionTotals', () => {
  const t = (direction: 'income' | 'expense', category: Transaction['category'], amount: string, occurredOn: string): Transaction => ({
    id: `${category}${occurredOn}`,
    propertyId: 'p1',
    direction,
    category,
    amount,
    currency: 'EUR',
    occurredOn,
    createdAt: now,
  });

  it('separates operating expenses from debt service and capex', () => {
    const totals = transactionTotals(
      [
        t('income', 'rent', '1500', '2026-11-01'),
        t('expense', 'maintenance', '200', '2026-11-05'),
        t('expense', 'mortgage_payment', '1199.10', '2026-11-01'),
        t('expense', 'renovation', '5000', '2026-11-10'),
        t('income', 'rent', '1500', '2025-01-01'),
      ],
      '2026-01-01',
      '2026-12-31',
    );
    expect(totals.income.toString()).toBe('1500');
    expect(totals.expenses.toString()).toBe('6399.1');
    expect(totals.noi.toString()).toBe('1300');
    expect(totals.net.toString()).toBe('-4899.1');
  });
});
