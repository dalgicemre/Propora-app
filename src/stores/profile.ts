/**
 * Investor profile captured during onboarding. Every question is optional
 * except language and reporting currency, which have device-based defaults.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { PropertyType } from '@/domain/types';
import { persistStorage } from '@/lib/storage';

export type Experience = 'none' | 'first_purchase' | 'some' | 'experienced' | 'professional';
export type Objective =
  | 'rental_income'
  | 'capital_growth'
  | 'diversification'
  | 'residency'
  | 'own_use'
  | 'retirement'
  | 'currency_hedge';
export type BudgetBand = 'under_100k' | '100k_250k' | '250k_500k' | '500k_1m' | '1m_5m' | 'over_5m';
export type Horizon = 'under_3' | '3_5' | '5_10' | '10_20' | 'over_20';
export type Ownership = 'none' | 'one' | 'two_to_five' | 'six_plus';

export interface InvestorProfile {
  readonly countryOfResidence?: string;
  readonly experience?: Experience;
  readonly objectives: readonly Objective[];
  readonly budget?: BudgetBand;
  readonly targetCountries: readonly string[];
  readonly propertyTypes: readonly PropertyType[];
  /** Expected gross yield as a fraction, e.g. "0.06". */
  readonly expectedYield?: string;
  readonly horizon?: Horizon;
  readonly ownership?: Ownership;
}

interface ProfileState extends InvestorProfile {
  update(patch: Partial<InvestorProfile>): void;
  reset(): void;
}

const EMPTY: InvestorProfile = { objectives: [], targetCountries: [], propertyTypes: [] };

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      ...EMPTY,
      update: (patch) => set(patch),
      reset: () => set(EMPTY),
    }),
    { name: 'propora.profile', storage: persistStorage, version: 1 },
  ),
);

export function isPropertyOwner(p: InvestorProfile): boolean {
  return p.ownership !== undefined && p.ownership !== 'none';
}
