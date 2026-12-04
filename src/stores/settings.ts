/**
 * Device-level app settings, persisted locally. Synced to the user's
 * profile in Supabase when signed in (see src/data/sync.ts).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { FxRate } from '@/lib/finance';
import { persistStorage } from '@/lib/storage';

export type ThemePreference = 'system' | 'light' | 'dark';
export type AppLanguage = 'en' | 'tr';

export const DASHBOARD_WIDGETS = [
  'portfolio_value',
  'cash_flow',
  'yields',
  'debt',
  'allocation_country',
  'allocation_currency',
  'value_history',
  'upcoming',
  'quick_calculator',
  'saved_opportunities',
  'recent_analyses',
  'goals',
  'learn',
] as const;
export type DashboardWidget = (typeof DASHBOARD_WIDGETS)[number];

export interface SettingsState {
  readonly themePreference: ThemePreference;
  /** null follows the device language. */
  readonly language: AppLanguage | null;
  readonly reportingCurrency: string;
  readonly hasCompletedOnboarding: boolean;
  readonly hiddenWidgets: readonly DashboardWidget[];
  /** Exchange rates entered by the user, with date. Never fetched or invented silently. */
  readonly fxRates: readonly FxRate[];
  readonly analyticsConsent: boolean;
  readonly crashReportingConsent: boolean;
  /**
   * Show the built-in sample portfolio and analyses. Sample records are
   * generated in memory, always labelled, read-only and never stored or synced.
   */
  readonly showSampleData: boolean;
  setThemePreference(value: ThemePreference): void;
  setLanguage(value: AppLanguage | null): void;
  setReportingCurrency(value: string): void;
  completeOnboarding(): void;
  resetOnboarding(): void;
  toggleWidget(widget: DashboardWidget): void;
  upsertFxRate(rate: FxRate): void;
  removeFxRate(base: string, quote: string): void;
  setAnalyticsConsent(value: boolean): void;
  setCrashReportingConsent(value: boolean): void;
  setShowSampleData(value: boolean): void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'system',
      language: null,
      reportingCurrency: 'EUR',
      hasCompletedOnboarding: false,
      hiddenWidgets: [],
      fxRates: [],
      analyticsConsent: false,
      crashReportingConsent: true,
      showSampleData: false,
      setThemePreference: (themePreference) => set({ themePreference }),
      setLanguage: (language) => set({ language }),
      setReportingCurrency: (reportingCurrency) => set({ reportingCurrency }),
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      resetOnboarding: () => set({ hasCompletedOnboarding: false }),
      toggleWidget: (widget) =>
        set((s) => ({
          hiddenWidgets: s.hiddenWidgets.includes(widget)
            ? s.hiddenWidgets.filter((w) => w !== widget)
            : [...s.hiddenWidgets, widget],
        })),
      upsertFxRate: (rate) =>
        set((s) => ({
          fxRates: [...s.fxRates.filter((r) => !(r.base === rate.base && r.quote === rate.quote)), rate],
        })),
      removeFxRate: (base, quote) =>
        set((s) => ({ fxRates: s.fxRates.filter((r) => !(r.base === base && r.quote === quote)) })),
      setAnalyticsConsent: (analyticsConsent) => set({ analyticsConsent }),
      setCrashReportingConsent: (crashReportingConsent) => set({ crashReportingConsent }),
      setShowSampleData: (showSampleData) => set({ showSampleData }),
    }),
    { name: 'propora.settings', storage: persistStorage, version: 1 },
  ),
);
