import { router } from 'expo-router';
import { RefreshControl, View } from 'react-native';

import { SampleBanner } from '@/components/common/SampleBanner';
import { ErrorView, LoadingList } from '@/components/common/StateViews';
import { PropertyRow } from '@/components/lists/PropertyRow';
import { Button, Card, EmptyState, ListRow, MetricGrid, MetricTile, Screen, Section, Text } from '@/components/ui';
import { usePortfolio } from '@/features/portfolio/usePortfolio';
import { openPaywall, usePlan } from '@/features/subscription/usePlan';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function PortfolioScreen() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const portfolio = usePortfolio();
  const { isPro, limits } = usePlan();
  const showSample = useSettings((s) => s.showSampleData);
  const s = portfolio.data?.summary;
  const ownCount = portfolio.data?.ownCount ?? 0;
  const atLimit = !isPro && ownCount >= limits.portfolioProperties;

  const add = () => (atLimit ? openPaywall('unlimited_properties') : router.push('/property/edit'));

  return (
    <Screen
      underHeader
      title={t('portfolio.title')}
      subtitle={s ? t('portfolio.subtitle', { count: s.propertyCount }) : undefined}
      headerRight={<Button label={t('common.add')} icon="add" size="sm" variant="secondary" onPress={add} testID="portfolio-add" />}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void portfolio.refetch()} tintColor={colors.textSecondary} />}
      testID="portfolio-screen"
    >
      {showSample ? <SampleBanner /> : null}
      {portfolio.isLoading ? (
        <LoadingList />
      ) : portfolio.error ? (
        <ErrorView onRetry={() => void portfolio.refetch()} />
      ) : !s || s.propertyCount === 0 ? (
        <EmptyState
          icon="portfolio"
          title={t('portfolio.emptyTitle')}
          body={t('portfolio.emptyBody')}
          actionLabel={t('portfolio.add')}
          onAction={add}
        />
      ) : (
        <>
          <Section>
            <Card>
              <MetricGrid>
                <MetricTile label={t('metrics.marketValue')} value={fmt.money(s.totalMarketValue, s.reportingCurrency, { wholeUnits: true })} />
                <MetricTile label={t('metrics.equity')} value={fmt.money(s.totalEquity, s.reportingCurrency, { wholeUnits: true })} />
                <MetricTile
                  label={t('metrics.monthlyCashFlow')}
                  value={fmt.money(s.monthlyNetCashFlow, s.reportingCurrency, { wholeUnits: true, signed: true })}
                  tone={s.monthlyNetCashFlow.isNegative() ? 'negative' : 'positive'}
                />
                <MetricTile label={t('metrics.netYield')} value={s.netYield.ok ? fmt.percent(s.netYield.value) : null} metric={s.netYield} />
              </MetricGrid>
              {s.unconvertedCurrencies.length ? (
                <Text variant="caption" color="warning" style={{ marginTop: spacing.md }}>
                  {t('home.unconvertedBody', { currencies: s.unconvertedCurrencies.join(', '), reporting: s.reportingCurrency })}
                </Text>
              ) : null}
            </Card>
          </Section>

          <Section>
            <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
              {s.positions.map((pos, i) => (
                <PropertyRow key={pos.property.id} position={pos} divider={i < s.positions.length - 1} />
              ))}
            </Card>
            {atLimit ? (
              <Text variant="caption" color="textTertiary">
                {t('portfolio.freeLimit', { limit: limits.portfolioProperties })}
              </Text>
            ) : null}
          </Section>
        </>
      )}

      <Section>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow icon="payments" title={t('portfolio.rentals')} onPress={() => router.push('/rentals')} />
          <ListRow icon="calendar" title={t('portfolio.upcoming')} onPress={() => router.push('/notifications')} />
          <ListRow icon="document" title={t('portfolio.reports')} onPress={() => router.push('/reports')} divider={false} />
        </Card>
      </Section>
      <View style={{ height: spacing.lg }} />
    </Screen>
  );
}
