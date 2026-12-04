/**
 * Investor plan paywall. Prices, periods and trial terms come from the store
 * through RevenueCat; nothing here is hard-coded. Shows the auto-renewal
 * terms the App Store and Google Play require.
 *
 * Params: feature (the Pro feature that brought the user here).
 */
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

import { Button, Card, Icon, Screen, Section, Text } from '@/components/ui';
import { brand } from '@/brand';
import {
  getCurrentOffering,
  isPurchasingAvailable,
  packagePeriod,
  purchase,
  restorePurchases,
  useSubscription,
  type PackagePeriod,
} from '@/data/subscriptions';
import { FREE_LIMITS, PRO_FEATURES, type ProFeature } from '@/features/subscription/plan';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { reportError } from '@/lib/monitoring';
import { useTheme } from '@/theme/ThemeProvider';

const PERIOD_ORDER: Record<PackagePeriod, number> = { annual: 0, monthly: 1, lifetime: 2, other: 3 };

function isFeature(value: string | undefined): value is ProFeature {
  return (PRO_FEATURES as readonly string[]).includes(value ?? '');
}

export default function SubscriptionScreen() {
  const params = useLocalSearchParams<{ feature?: string }>();
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const isPro = useSubscription((s) => s.isPro);
  const managementUrl = useSubscription((s) => s.managementUrl);
  const feature = isFeature(params.feature) ? params.feature : undefined;
  const offering = useQuery({ queryKey: ['offering'], queryFn: getCurrentOffering, enabled: isPurchasingAvailable });
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);

  useEffect(() => {
    track('paywall_viewed', feature ? { feature } : undefined);
  }, [feature]);

  const packages = [...(offering.data?.availablePackages ?? [])].sort((a, b) => PERIOD_ORDER[packagePeriod(a)] - PERIOD_ORDER[packagePeriod(b)]);
  const chosen = packages.find((p) => p.identifier === selected) ?? packages[0];

  const buy = async (pkg: PurchasesPackage) => {
    setBusy('buy');
    try {
      const outcome = await purchase(pkg);
      if (outcome === 'purchased') {
        track('purchase_completed', { period: packagePeriod(pkg) });
        Alert.alert(t('subscription.purchased'));
        router.back();
      }
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('common.errorBody'));
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const active = await restorePurchases();
      Alert.alert(active ? t('subscription.restored') : t('subscription.nothingToRestore'));
      if (active) router.back();
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('common.errorBody'));
    } finally {
      setBusy(null);
    }
  };

  const periodLabel = (pkg: PurchasesPackage) => {
    switch (packagePeriod(pkg)) {
      case 'monthly':
        return t('subscription.periodMonthly');
      case 'annual':
        return t('subscription.periodAnnual');
      case 'lifetime':
        return t('subscription.periodLifetime');
      default:
        return pkg.product.title;
    }
  };

  return (
    <Screen
      underHeader
      footer={
        isPro ? (
          managementUrl ? (
            <Button label={t('subscription.manage')} variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(managementUrl)} fullWidth />
          ) : null
        ) : isPurchasingAvailable && chosen ? (
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('subscription.subscribe')}
              size="lg"
              loading={busy === 'buy'}
              disabled={busy !== null}
              onPress={() => void buy(chosen)}
              fullWidth
              testID="subscription-buy"
            />
            <Button
              label={t('subscription.restore')}
              variant="ghost"
              loading={busy === 'restore'}
              disabled={busy !== null}
              onPress={() => void restore()}
              fullWidth
              testID="subscription-restore"
            />
          </View>
        ) : null
      }
      testID="subscription-screen"
    >
      <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
        <Icon name="premium" size={32} color={colors.accentText} />
        <Text variant="display">{t('subscription.title')}</Text>
        <Text color="textSecondary">{feature ? t('subscription.locked') : t('subscription.subtitle')}</Text>
      </View>

      <Section>
        <Card>
          {PRO_FEATURES.map((f) => (
            <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm }}>
              <Icon name="checkCircle" size={18} color={f === feature ? colors.accentText : colors.positive} />
              <Text variant={f === feature ? 'headline' : 'body'} style={{ flex: 1 }}>
                {t(`subscription.features.${f}`)}
              </Text>
            </View>
          ))}
        </Card>
        <Text variant="caption" color="textTertiary">
          {t('subscription.freeIncludes', {
            analyses: FREE_LIMITS.savedAnalyses,
            properties: FREE_LIMITS.portfolioProperties,
            years: FREE_LIMITS.projectionYears,
          })}
        </Text>
      </Section>

      {isPro ? (
        <Card tone="muted">
          <Text>{t('subscription.active')}</Text>
        </Card>
      ) : !isPurchasingAvailable ? (
        <Card tone="muted">
          <Text variant="footnote" color="textSecondary">
            {t('subscription.unavailable')}
          </Text>
        </Card>
      ) : offering.isLoading ? (
        <Card tone="muted">
          <Text variant="footnote" color="textSecondary">
            {t('common.loading')}
          </Text>
        </Card>
      ) : packages.length === 0 ? (
        <Card tone="muted">
          <Text variant="footnote" color="textSecondary">
            {t('subscription.noOfferings')}
          </Text>
          <Button label={t('common.retry')} variant="ghost" size="sm" onPress={() => void offering.refetch()} />
        </Card>
      ) : (
        <Section>
          {packages.map((pkg) => {
            const active = pkg.identifier === chosen?.identifier;
            const intro = pkg.product.introPrice;
            return (
              <Pressable
                key={pkg.identifier}
                onPress={() => setSelected(pkg.identifier)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                testID={`package-${pkg.identifier}`}
                style={{
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? colors.accent : colors.border,
                  borderRadius: radii.lg,
                  padding: spacing.lg,
                  backgroundColor: colors.surface,
                  gap: spacing.xs,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="headline">{periodLabel(pkg)}</Text>
                  <Text variant="figureS">{pkg.product.priceString}</Text>
                </View>
                {intro && intro.price === 0 ? (
                  <Text variant="caption" color="positive">
                    {t('subscription.trial', { price: pkg.product.priceString })}
                  </Text>
                ) : null}
                {pkg.product.description ? (
                  <Text variant="caption" color="textSecondary">
                    {pkg.product.description}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </Section>
      )}

      <Text variant="caption" color="textTertiary" style={{ marginTop: spacing.lg }}>
        {t('subscription.legal')}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md }}>
        <Text variant="footnote" color="accentText" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(brand.web.termsUrl)}>
          {t('profile.terms')}
        </Text>
        <Text variant="footnote" color="accentText" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(brand.web.privacyPolicyUrl)}>
          {t('profile.privacyPolicy')}
        </Text>
      </View>
    </Screen>
  );
}
