/**
 * Resolution of fixed / percentage cost inputs into amounts.
 */
import { D, Decimal, ZERO } from './decimal';
import type { CostBase, CostInput } from './inputs';

export type CostBases = Partial<Record<CostBase, Decimal>>;

export class MissingCostBaseError extends Error {
  constructor(readonly base: CostBase) {
    super(`Cost is a percentage of "${base}", which is not available in this context`);
  }
}

/** Amount of a cost given the available bases. An omitted cost is zero. */
export function resolveCost(cost: CostInput | undefined, bases: CostBases): Decimal {
  if (!cost) return ZERO;
  if (cost.kind === 'fixed') return D(cost.amount);
  const base = bases[cost.base];
  if (base === undefined) throw new MissingCostBaseError(cost.base);
  return base.times(D(cost.rate));
}

/** True when the cost scales with collected (effective) rent, i.e. varies with occupancy. */
export function isOccupancyVariable(cost: CostInput | undefined): boolean {
  return cost?.kind === 'percent' && cost.base === 'effective_rent';
}
