/** App settings: appearance, language, currency, dashboard, sample data and consents. */
import { router } from 'expo-router';

import { SwitchRow } from '@/components/forms/SwitchRow';
import { Card, ListRow, Screen, Section, Segmented, SelectField } from '@/components/ui';
import { useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { applyLanguage, useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useSettings, type AppLanguage, type ThemePreference } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

type LanguageChoice = AppLanguage | 'system';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const s = useSettings();
  const currencyOptions = useCurrencyOptions();

  const setLanguage = (choice: LanguageChoice) => {
    const value = choice === 'system' ? null : choice;
    s.setLanguage(value);
    applyLanguage(value);
  };

  return (
    <Screen underHeader testID="settings-screen">
      <Section title={t('settings.appearance')}>
        <Segmented<ThemePreference>
          value={s.themePreference}
          onChange={s.setThemePreference}
          accessibilityLabel={t('settings.appearance')}
          options={[
            { value: 'system', label: t('common.system') },
            { value: 'light', label: t('settings.light') },
            { value: 'dark', label: t('settings.dark') },
          ]}
        />
      </Section>

      <Section title={t('settings.language')}>
        <Segmented<LanguageChoice>
          value={s.language ?? 'system'}
          onChange={setLanguage}
          accessibilityLabel={t('settings.language')}
          options={[
            { value: 'system', label: t('common.system') },
            { value: 'en', label: 'English' },
            { value: 'tr', label: 'Türkçe' },
          ]}
        />
      </Section>

      <Section title={t('settings.reportingCurrency')}>
        <SelectField
          label={t('settings.reportingCurrency')}
          value={s.reportingCurrency}
          options={currencyOptions}
          onChange={s.setReportingCurrency}
          testID="settings-currency"
        />
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow icon="currency" title={t('settings.exchangeRates')} onPress={() => router.push('/exchange-rates')} />
          <ListRow icon="tune" title={t('settings.dashboard')} onPress={() => router.push('/customize')} divider={false} />
        </Card>
      </Section>

      <Section>
        <SwitchRow
          label={t('settings.sampleData')}
          description={t('settings.sampleDataBody')}
          value={s.showSampleData}
          onChange={(value) => {
            s.setShowSampleData(value);
            if (value) track('sample_data_enabled');
          }}
          testID="settings-sample-data"
        />
      </Section>

      <Section title={t('settings.privacy')}>
        <SwitchRow
          label={t('settings.analytics')}
          description={t('settings.analyticsBody')}
          value={s.analyticsConsent}
          onChange={s.setAnalyticsConsent}
          testID="settings-analytics"
        />
        <SwitchRow
          label={t('settings.crashReports')}
          description={t('settings.crashReportsBody')}
          value={s.crashReportingConsent}
          onChange={s.setCrashReportingConsent}
        />
      </Section>

      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow
          icon="profile"
          title={t('settings.redoOnboarding')}
          onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })}
          divider={false}
        />
      </Card>
    </Screen>
  );
}
