/**
 * What the free plan includes and what the Investor plan unlocks (called "Pro"
 * in code). One place to tune the paywall without touching screens.
 */
export const FREE_LIMITS = {
  savedAnalyses: 3,
  portfolioProperties: 1,
  /** Longest projection horizon available on the free plan, in years. */
  projectionYears: 5,
  /** Opportunities compared side by side. */
  comparisonItems: 2,
} as const;

export const PRO_LIMITS = {
  savedAnalyses: Number.POSITIVE_INFINITY,
  portfolioProperties: Number.POSITIVE_INFINITY,
  projectionYears: 30,
  comparisonItems: 4,
} as const;

export type PlanLimits = { readonly [K in keyof typeof FREE_LIMITS]: number };

export type ProFeature =
  | 'unlimited_analyses'
  | 'unlimited_properties'
  | 'long_projections'
  | 'scenarios'
  | 'comparison'
  | 'reports'
  | 'multi_currency'
  | 'documents';

export const PRO_FEATURES: readonly ProFeature[] = [
  'unlimited_analyses',
  'unlimited_properties',
  'long_projections',
  'scenarios',
  'comparison',
  'reports',
  'multi_currency',
  'documents',
];
