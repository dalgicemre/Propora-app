import { router } from 'expo-router';

import { useSubscription } from '@/data/subscriptions';

import { FREE_LIMITS, PRO_LIMITS, type PlanLimits, type ProFeature } from './plan';

/** The user's plan and its limits. Sample records never count against limits. */
export function usePlan(): { readonly isPro: boolean; readonly limits: PlanLimits } {
  const isPro = useSubscription((s) => s.isPro);
  return { isPro, limits: isPro ? PRO_LIMITS : FREE_LIMITS };
}

export function openPaywall(feature?: ProFeature): void {
  router.push(feature ? { pathname: '/subscription', params: { feature } } : '/subscription');
}
