/**
 * First-party, opt-in product analytics. Off unless the user consents in
 * Settings. Events are a fixed list with no free text, no amounts, no
 * locations and no account id: only a random per-install id, so usage can be
 * counted without identifying anyone. Stored in the analytics_events table,
 * which clients can insert into but never read.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '@/data/ids';
import { supabase } from '@/data/supabase';
import { persistStorage } from '@/lib/storage';
import { useSettings } from '@/stores/settings';

export type AnalyticsEvent =
  | 'onboarding_completed'
  | 'analysis_calculated'
  | 'analysis_saved'
  | 'comparison_viewed'
  | 'property_added'
  | 'report_exported'
  | 'paywall_viewed'
  | 'purchase_completed'
  | 'sample_data_enabled'
  | 'listings_searched'
  | 'listing_opened'
  | 'listing_analyzed'
  | 'assistant_request'
  | 'listing_saved'
  | 'preference_changed'
  | 'place_changed'
  | 'listing_source_changed'
  | 'similar_homes_opened'
  | 'more_homes_opened'
  | 'search_expanded'
  | 'listing_source_opened'
  | 'comparison_report_opened'
  | 'comparison_report_exported';

const useInstallId = create<{ id: string }>()(
  persist(() => ({ id: newId() }), { name: 'propora.install-id', storage: persistStorage }),
);

export function track(event: AnalyticsEvent, props?: Readonly<Record<string, string | number | boolean>>): void {
  if (!supabase || !useSettings.getState().analyticsConsent) return;
  void supabase
    .from('analytics_events')
    .insert({
      name: event,
      anonymous_id: useInstallId.getState().id,
      platform: Platform.OS,
      app_version: Constants.expoConfig?.version ?? null,
      props: props ?? {},
    })
    .then(() => undefined, () => undefined);
}
