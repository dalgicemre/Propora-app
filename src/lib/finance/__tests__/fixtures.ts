import type { InvestmentInputs } from '../inputs';

/**
 * Worked example used across tests and in docs/FINANCIAL_FORMULAS.md.
 * All-cash purchase of an 80 m² apartment.
 */
export const CASH_PURCHASE: InvestmentInputs = {
  currency: 'EUR',
  purchasePrice: 200_000,
  areaSqm: 80,
  monthlyRent: 1_000,
  vacancyRate: '0.05',
  acquisition: {
    purchaseTaxes: { kind: 'percent', rate: '0.04', base: 'purchase_price' },
    legalFees: { kind: 'fixed', amount: 1_500 },
    agentCommission: { kind: 'percent', rate: '0.02', base: 'purchase_price' },
    renovation: { kind: 'fixed', amount: 5_000 },
    furnishing: { kind: 'fixed', amount: 3_000 },
  },
  operatingExpenses: {
    maintenance: { kind: 'fixed', amount: 1_200 },
    insurance: { kind: 'fixed', amount: 400 },
    propertyTax: { kind: 'percent', rate: '0.002', base: 'property_value' },
    managementFee: { kind: 'percent', rate: '0.08', base: 'effective_rent' },
  },
};

/** The same property bought with a 75% loan at 5% over 25 years and a 1% arrangement fee. */
export const LEVERAGED_PURCHASE: InvestmentInputs = {
  ...CASH_PURCHASE,
  financing: {
    loanAmount: { kind: 'percent', rate: '0.75', base: 'purchase_price' },
    annualInterestRate: '0.05',
    termYears: 25,
    fees: { kind: 'percent', rate: '0.01', base: 'loan_amount' },
  },
};
