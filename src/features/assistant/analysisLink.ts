/**
 * Opens the investment analysis for a listing with what the assistant
 * already knows: the rent (the user's own figure first, else the estimate
 * from comparable asking rents) and the user's cost and vacancy assumptions.
 * Every value stays editable on the form and keeps its "estimate" tag.
 */
import type { Href } from 'expo-router';

import { DEFAULT_VACANCY, type RentEvidence, type YieldAssumptions } from '@/features/listings/rentEvidence';
import type { Listing } from '@/features/listings/types';

export function analysisHref(listing: Listing, a: Partial<YieldAssumptions>, evidence: RentEvidence): Href {
  const estimated = evidence.kind === 'estimate' ? evidence.monthlyRent.toFixed(0) : undefined;
  const rent = a.monthlyRent ?? estimated;
  return {
    pathname: '/analysis/from-listing',
    params: {
      id: listing.id,
      ...(rent ? { rent, rentFrom: a.monthlyRent ? 'user' : 'estimate' } : {}),
      ...(a.annualCosts ? { costs: a.annualCosts } : {}),
      ...(a.purchaseCostRate ? { purchase: a.purchaseCostRate } : {}),
      ...(a.vacancyRate && a.vacancyRate !== DEFAULT_VACANCY ? { vacancy: a.vacancyRate } : {}),
    },
  };
}
