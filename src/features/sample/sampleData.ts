/**
 * Built-in sample portfolio and opportunities, so people without their own
 * records can see what the dashboard and analyzer do.
 *
 * Rules:
 *  - Generated in memory relative to "today"; never stored in the database or synced.
 *  - Every record has `isDemo: true` and an id starting with "sample-", and
 *    the UI labels it as sample data. Sample records are read-only.
 *  - Figures are illustrative, not market data. The exchange rates below are
 *    used only for sample properties, and only for currencies that none of the
 *    user's own properties use, so a real record is never converted at an
 *    illustrative rate.
 */
import { D, type FxRate, type InvestmentInputs } from '@/lib/finance';
import type { IsoDate, Property, SavedAnalysis, Transaction, Valuation } from '@/domain/types';

export const SAMPLE_ID_PREFIX = 'sample-';

export function isSampleId(id: string | undefined): boolean {
  return !!id && id.startsWith(SAMPLE_ID_PREFIX);
}

/** Thrown when code tries to change a sample record. */
export class SampleReadOnlyError extends Error {
  constructor() {
    super('Sample data is read-only.');
  }
}

function shift(date: IsoDate, years: number, months = 0): IsoDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = (y + years) * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, daysInMonth)).padStart(2, '0')}`;
}

function firstOfMonth(date: IsoDate, monthsBack: number): IsoDate {
  return shift(`${date.slice(0, 7)}-01`, 0, -monthsBack);
}

const STAMP = '2026-01-01T00:00:00.000Z';

export interface SampleData {
  readonly properties: Property[];
  readonly valuations: Valuation[];
  readonly transactions: Transaction[];
  readonly analyses: SavedAnalysis[];
}

export function sampleData(today: IsoDate): SampleData {
  const lisbonBought = shift(today, -4, -2);
  const valenciaBought = shift(today, -2, -5);
  const dubaiBought = shift(today, -1, -1);

  const properties: Property[] = [
    {
      id: 'sample-property-lisbon',
      name: 'Lisbon · Campo de Ourique',
      type: 'apartment',
      country: 'PT',
      city: 'Lisbon',
      neighborhood: 'Campo de Ourique',
      currency: 'EUR',
      purchaseDate: lisbonBought,
      purchasePrice: '285000',
      purchasePriceKind: 'transaction',
      acquisitionCosts: '21400',
      ownershipShare: '1',
      areaSqm: '78',
      rooms: 2,
      buildingYear: 1998,
      occupancy: 'let',
      monthlyRent: '1450',
      monthlyOperatingExpenses: '265',
      rentDueDay: 1,
      mortgage: {
        lender: 'Sample Bank',
        originalPrincipal: '199500',
        annualRate: '0.039',
        termYears: 30,
        startDate: lisbonBought,
        rateType: 'fixed',
      },
      notes: 'Sample property. Figures are illustrative.',
      isDemo: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    {
      id: 'sample-property-valencia',
      name: 'Valencia · Ruzafa',
      type: 'apartment',
      country: 'ES',
      city: 'Valencia',
      neighborhood: 'Ruzafa',
      currency: 'EUR',
      purchaseDate: valenciaBought,
      purchasePrice: '190000',
      purchasePriceKind: 'transaction',
      acquisitionCosts: '22800',
      ownershipShare: '0.5',
      areaSqm: '64',
      rooms: 2,
      buildingYear: 1972,
      occupancy: 'let',
      monthlyRent: '1100',
      monthlyOperatingExpenses: '210',
      rentDueDay: 5,
      notes: 'Sample property, co-owned 50%. Figures are illustrative.',
      isDemo: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    {
      id: 'sample-property-dubai',
      name: 'Dubai · Marina studio',
      type: 'apartment',
      country: 'AE',
      city: 'Dubai',
      neighborhood: 'Dubai Marina',
      currency: 'AED',
      purchaseDate: dubaiBought,
      purchasePrice: '1150000',
      purchasePriceKind: 'transaction',
      acquisitionCosts: '52000',
      ownershipShare: '1',
      areaSqm: '46',
      rooms: 1,
      buildingYear: 2012,
      occupancy: 'vacant',
      monthlyRent: '7500',
      monthlyOperatingExpenses: '1250',
      notes: 'Sample property between tenants. Figures are illustrative.',
      isDemo: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    },
  ];

  const valuation = (id: string, propertyId: string, value: string, currency: string, valuedOn: IsoDate, kind: Valuation['kind'], source?: string): Valuation => ({
    id: `sample-valuation-${id}`,
    propertyId,
    value,
    currency,
    kind,
    valuedOn,
    source,
    createdAt: STAMP,
  });

  const valuations: Valuation[] = [
    valuation('lisbon-1', 'sample-property-lisbon', '296000', 'EUR', shift(lisbonBought, 1), 'owner_estimate'),
    valuation('lisbon-2', 'sample-property-lisbon', '309000', 'EUR', shift(lisbonBought, 2), 'comparable_sales', 'Three nearby sales'),
    valuation('lisbon-3', 'sample-property-lisbon', '321000', 'EUR', shift(lisbonBought, 3, 6), 'appraisal', 'Bank appraisal'),
    valuation('valencia-1', 'sample-property-valencia', '201000', 'EUR', shift(valenciaBought, 1, 6), 'owner_estimate'),
    valuation('dubai-1', 'sample-property-dubai', '1210000', 'AED', shift(dubaiBought, 0, 10), 'comparable_sales', 'Two sales in the same tower'),
  ];

  const transactions: Transaction[] = [];
  for (let i = 0; i < 6; i++) {
    const month = firstOfMonth(today, i);
    if (month > today) continue;
    transactions.push({
      id: `sample-tx-lisbon-rent-${i}`,
      propertyId: 'sample-property-lisbon',
      direction: 'income',
      category: 'rent',
      amount: '1450',
      currency: 'EUR',
      occurredOn: shift(month, 0, 0),
      createdAt: STAMP,
    });
    transactions.push({
      id: `sample-tx-valencia-rent-${i}`,
      propertyId: 'sample-property-valencia',
      direction: 'income',
      category: 'rent',
      amount: '1100',
      currency: 'EUR',
      occurredOn: `${month.slice(0, 8)}05`,
      createdAt: STAMP,
    });
  }
  transactions.push(
    {
      id: 'sample-tx-lisbon-insurance',
      propertyId: 'sample-property-lisbon',
      direction: 'expense',
      category: 'insurance',
      amount: '340',
      currency: 'EUR',
      occurredOn: firstOfMonth(today, 2),
      createdAt: STAMP,
    },
    {
      id: 'sample-tx-dubai-service',
      propertyId: 'sample-property-dubai',
      direction: 'expense',
      category: 'service_charge',
      amount: '7400',
      currency: 'AED',
      occurredOn: firstOfMonth(today, 1),
      createdAt: STAMP,
    },
  );

  const porto: InvestmentInputs = {
    currency: 'EUR',
    purchasePrice: '210000',
    areaSqm: '58',
    monthlyRent: '1000',
    vacancyRate: '0.05',
    acquisition: {
      purchaseTaxes: { kind: 'percent', rate: '0.06', base: 'purchase_price' },
      registrationCosts: { kind: 'fixed', amount: '1200' },
      legalFees: { kind: 'fixed', amount: '1500' },
      renovation: { kind: 'fixed', amount: '8000' },
    },
    operatingExpenses: {
      maintenance: { kind: 'percent', rate: '0.05', base: 'effective_rent' },
      insurance: { kind: 'fixed', amount: '300' },
      propertyTax: { kind: 'fixed', amount: '450' },
      serviceCharges: { kind: 'fixed', amount: '900' },
      managementFee: { kind: 'percent', rate: '0.08', base: 'effective_rent' },
    },
    financing: {
      loanAmount: { kind: 'percent', rate: '0.7', base: 'purchase_price' },
      annualInterestRate: '0.04',
      termYears: 30,
      rateType: 'variable',
      fees: { kind: 'fixed', amount: '1500' },
    },
    assumptions: {
      rentGrowthRate: '0.02',
      expenseGrowthRate: '0.025',
      appreciationRate: '0.025',
      inflationRate: '0.02',
      discountRate: '0.07',
      holdingPeriodYears: 10,
      sellingCosts: { kind: 'percent', rate: '0.05', base: 'sale_price' },
    },
  };

  const berlin: InvestmentInputs = {
    currency: 'EUR',
    purchasePrice: '395000',
    areaSqm: '71',
    monthlyRent: '1380',
    vacancyRate: '0.03',
    acquisition: {
      purchaseTaxes: { kind: 'percent', rate: '0.06', base: 'purchase_price' },
      registrationCosts: { kind: 'percent', rate: '0.02', base: 'purchase_price' },
      agentCommission: { kind: 'percent', rate: '0.0357', base: 'purchase_price' },
    },
    operatingExpenses: {
      maintenance: { kind: 'fixed', amount: '1400' },
      insurance: { kind: 'fixed', amount: '250' },
      propertyTax: { kind: 'fixed', amount: '380' },
      managementFee: { kind: 'fixed', amount: '420' },
    },
    financing: null,
    assumptions: {
      rentGrowthRate: '0.025',
      expenseGrowthRate: '0.02',
      appreciationRate: '0.02',
      inflationRate: '0.02',
      discountRate: '0.06',
      holdingPeriodYears: 15,
      sellingCosts: { kind: 'percent', rate: '0.04', base: 'sale_price' },
    },
  };

  const analyses: SavedAnalysis[] = [
    {
      id: 'sample-analysis-porto',
      name: 'Porto · Bonfim 1-bed',
      propertyType: 'apartment',
      country: 'PT',
      city: 'Porto',
      neighborhood: 'Bonfim',
      rooms: 1,
      buildingYear: 1965,
      priceKind: 'asking',
      inputs: porto,
      provenance: {
        purchasePrice: 'confirmed',
        monthlyRent: 'estimate',
        vacancyRate: 'assumption',
        acquisitionCosts: 'estimate',
        operatingExpenses: 'estimate',
        financing: 'assumption',
        areaSqm: 'confirmed',
      },
      status: 'negotiating',
      notes: 'Sample opportunity. Figures are illustrative.',
      isDemo: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    {
      id: 'sample-analysis-berlin',
      name: 'Berlin · Neukölln 2-bed',
      propertyType: 'apartment',
      country: 'DE',
      city: 'Berlin',
      neighborhood: 'Neukölln',
      rooms: 2,
      buildingYear: 1908,
      priceKind: 'asking',
      inputs: berlin,
      provenance: {
        purchasePrice: 'confirmed',
        monthlyRent: 'confirmed',
        acquisitionCosts: 'estimate',
        operatingExpenses: 'estimate',
        vacancyRate: 'assumption',
        areaSqm: 'confirmed',
      },
      status: 'viewing_scheduled',
      notes: 'Sample opportunity bought without a mortgage. Figures are illustrative.',
      isDemo: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    },
  ];

  return { properties, valuations, transactions, analyses };
}

/**
 * Illustrative units of each currency per 1 EUR, for converting SAMPLE
 * properties only. Not market data; reporting currencies outside this table
 * show the normal "exchange rate needed" notice.
 */
const ILLUSTRATIVE_PER_EUR: Readonly<Record<string, string>> = {
  EUR: '1',
  USD: '1.16',
  GBP: '0.87',
  TRY: '49',
  AED: '4.26',
  CHF: '0.93',
  SAR: '4.35',
  QAR: '4.22',
};

/**
 * Illustrative rates from each sample currency to the reporting currency,
 * excluding any currency used by the user's own properties.
 */
export function sampleFxRates(reportingCurrency: string, realCurrencies: ReadonlySet<string>): FxRate[] {
  const target = ILLUSTRATIVE_PER_EUR[reportingCurrency];
  if (!target) return [];
  const rates: FxRate[] = [];
  for (const currency of ['EUR', 'AED']) {
    if (currency === reportingCurrency || realCurrencies.has(currency)) continue;
    const perEur = ILLUSTRATIVE_PER_EUR[currency]!;
    rates.push({
      base: currency,
      quote: reportingCurrency,
      rate: D(target).dividedBy(perEur).toDecimalPlaces(6).toString(),
      asOf: '2026-01-01',
      source: 'provider',
      providerName: 'sample',
    });
  }
  return rates;
}
