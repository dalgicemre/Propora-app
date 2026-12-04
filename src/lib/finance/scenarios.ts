/**
 * Pessimistic / base / optimistic scenarios.
 *
 * A scenario is the base case with documented shifts applied to the
 * assumptions. Shifts are absolute (in rate points): a rent growth shift of
 * −0.01 turns 3% growth into 2%. The defaults are deliberately simple stress
 * tests, not forecasts, and users can edit every value.
 */
import { D, Decimal, max, min, ONE, ZERO, type Numeric } from './decimal';
import type { InvestmentInputs } from './inputs';
import { projectInvestment, type Projection } from './analysis';

export type ScenarioKind = 'pessimistic' | 'base' | 'optimistic';

export interface ScenarioShift {
  readonly rentGrowthShift: Numeric;
  readonly expenseGrowthShift: Numeric;
  readonly appreciationShift: Numeric;
  readonly vacancyShift: Numeric;
  /** Applied to variable-rate loans only. */
  readonly interestRateShift: Numeric;
}

export const NO_SHIFT: ScenarioShift = {
  rentGrowthShift: 0,
  expenseGrowthShift: 0,
  appreciationShift: 0,
  vacancyShift: 0,
  interestRateShift: 0,
};

export const DEFAULT_SCENARIO_SHIFTS: Readonly<Record<ScenarioKind, ScenarioShift>> = {
  pessimistic: {
    rentGrowthShift: -0.01,
    expenseGrowthShift: 0.01,
    appreciationShift: -0.02,
    vacancyShift: 0.05,
    interestRateShift: 0.01,
  },
  base: NO_SHIFT,
  optimistic: {
    rentGrowthShift: 0.01,
    expenseGrowthShift: -0.005,
    appreciationShift: 0.01,
    vacancyShift: -0.02,
    interestRateShift: -0.005,
  },
};

/** Keep shifted growth rates above −100% so the model stays defined. */
const RATE_FLOOR = new Decimal('-0.99');

function shiftRate(value: Numeric | undefined, shift: Numeric): Decimal {
  return max(D(value ?? 0).plus(D(shift)), RATE_FLOOR);
}

export function applyScenario(inputs: InvestmentInputs, shift: ScenarioShift): InvestmentInputs {
  const a = inputs.assumptions ?? {};
  const vacancy = min(max(D(inputs.vacancyRate ?? 0).plus(D(shift.vacancyShift)), ZERO), ONE);
  const fin = inputs.financing;
  const financing =
    fin && fin.rateType === 'variable'
      ? {
          ...fin,
          // A loan quoted at a non-negative rate is never stressed below zero.
          annualInterestRate: D(fin.annualInterestRate).isNegative()
            ? D(fin.annualInterestRate).plus(D(shift.interestRateShift))
            : max(D(fin.annualInterestRate).plus(D(shift.interestRateShift)), ZERO),
        }
      : fin;
  return {
    ...inputs,
    vacancyRate: vacancy,
    financing,
    assumptions: {
      ...a,
      rentGrowthRate: shiftRate(a.rentGrowthRate, shift.rentGrowthShift),
      expenseGrowthRate: shiftRate(a.expenseGrowthRate, shift.expenseGrowthShift),
      appreciationRate: shiftRate(a.appreciationRate, shift.appreciationShift),
    },
  };
}

export function runScenarios(
  inputs: InvestmentInputs,
  holdingPeriodYears?: number,
  shifts: Readonly<Record<ScenarioKind, ScenarioShift>> = DEFAULT_SCENARIO_SHIFTS,
): Readonly<Record<ScenarioKind, Projection>> {
  return {
    pessimistic: projectInvestment(applyScenario(inputs, shifts.pessimistic), holdingPeriodYears),
    base: projectInvestment(applyScenario(inputs, shifts.base), holdingPeriodYears),
    optimistic: projectInvestment(applyScenario(inputs, shifts.optimistic), holdingPeriodYears),
  };
}
