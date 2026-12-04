/**
 * Where data lives, data export (JSON) and deletion: local data, or the
 * whole account (records, files and login) through the delete-account
 * Edge Function.
 */
import { useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';

import { SwitchRow } from '@/components/forms/SwitchRow';
import { Card, ListRow, Screen, Section, Text } from '@/components/ui';
import { brand } from '@/brand';
import { deleteAccount, useAuth } from '@/data/auth';
import { useRepository } from '@/data/hooks';
import { todayIso } from '@/data/ids';
import { useLocalData } from '@/data/localRepository';
import { useTranslation } from '@/i18n';
import { reportError } from '@/lib/monitoring';
import { useProfile } from '@/stores/profile';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function PrivacyScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const qc = useQueryClient();
  const repo = useRepository();
  const session = useAuth((s) => s.session);
  const settings = useSettings();
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);

  const fail = (e: unknown) => {
    reportError(e);
    Alert.alert(t('common.errorTitle'), t('common.errorBody'));
  };

  const exportData = async () => {
    setBusy('export');
    try {
      const [properties, valuations, transactions, analyses, costTemplates] = await Promise.all([
        repo.listProperties(),
        repo.listValuations(),
        repo.listTransactions(),
        repo.listAnalyses(),
        repo.listCostTemplates(),
      ]);
      const documents = (await Promise.all(properties.map((p) => repo.listDocuments(p.id)))).flat();
      const { update: _u, reset: _r, ...investorProfile } = useProfile.getState();
      const payload = {
        exportedAt: new Date().toISOString(),
        app: brand.appName,
        storage: repo.kind,
        settings: { reportingCurrency: settings.reportingCurrency, fxRates: settings.fxRates, language: settings.language },
        investorProfile,
        properties,
        valuations,
        transactions,
        documents,
        analyses,
        costTemplates,
      };
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
        Alert.alert(t('common.errorTitle'), t('subscription.unavailable'));
        return;
      }
      const file = new File(Paths.cache, `${brand.slug}-export-${todayIso()}.json`);
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(payload, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: t('privacy.export') });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const deleteLocal = () =>
    Alert.alert(t('privacy.deleteLocal'), t('privacy.deleteLocalBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          useLocalData.getState().clear();
          useProfile.getState().reset();
          settings.setShowSampleData(false);
          settings.resetOnboarding();
          qc.clear();
          router.replace('/onboarding');
        },
      },
    ]);

  const removeAccount = () =>
    Alert.alert(t('privacy.deleteConfirmTitle'), t('privacy.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('privacy.deleteAccount'),
        style: 'destructive',
        onPress: () =>
          void (async () => {
            setBusy('delete');
            try {
              await deleteAccount();
              qc.clear();
              Alert.alert(t('privacy.deleted'));
              router.replace('/(tabs)');
            } catch (e) {
              fail(e);
            } finally {
              setBusy(null);
            }
          })(),
      },
    ]);

  return (
    <Screen underHeader testID="privacy-screen">
      <Section title={t('privacy.storage')}>
        <Card tone="muted">
          <Text variant="footnote" color="textSecondary">
            {session ? t('privacy.storageAccount') : t('privacy.storageGuest')}
          </Text>
        </Card>
      </Section>

      <Section>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow
            icon="download"
            title={busy === 'export' ? t('common.loading') : t('privacy.export')}
            subtitle={t('privacy.exportBody')}
            onPress={busy ? undefined : () => void exportData()}
            testID="privacy-export"
          />
          <ListRow
            icon="delete"
            title={t('privacy.deleteLocal')}
            subtitle={t('privacy.deleteLocalBody')}
            onPress={deleteLocal}
            destructive
            divider={!!session}
            testID="privacy-delete-local"
          />
          {session ? (
            <ListRow
              icon="delete"
              title={busy === 'delete' ? t('common.loading') : t('privacy.deleteAccount')}
              subtitle={t('privacy.deleteAccountBody')}
              onPress={busy ? undefined : removeAccount}
              destructive
              divider={false}
              testID="privacy-delete-account"
            />
          ) : null}
        </Card>
      </Section>

      <Section title={t('privacy.consents')}>
        <SwitchRow label={t('settings.analytics')} description={t('settings.analyticsBody')} value={settings.analyticsConsent} onChange={settings.setAnalyticsConsent} />
        <SwitchRow
          label={t('settings.crashReports')}
          description={t('settings.crashReportsBody')}
          value={settings.crashReportingConsent}
          onChange={settings.setCrashReportingConsent}
        />
      </Section>

      <Section>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow
            icon="mail"
            title={t('privacy.contact')}
            subtitle={brand.contact.privacyEmail}
            onPress={() => void Linking.openURL(`mailto:${brand.contact.privacyEmail}`)}
            divider={false}
          />
        </Card>
      </Section>
    </Screen>
  );
}
