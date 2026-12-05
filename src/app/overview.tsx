/**
 * Home dashboard. Owners see their portfolio; everyone else sees research
 * tools, saved opportunities and goals. Every widget can be hidden.
 * Figures come only from the user's records or clearly labelled sample data.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { DonutChart, foldSlices, LineChart } from '@/components/charts';
import { SampleBanner } from '@/components/common/SampleBanner';
import { LoadingList } from '@/components/common/StateViews';
import { AnalysisRow } from '@/components/lists/AnalysisRow';
import { LearnList } from '@/components/lists/LearnList';
import { Badge, Button, Card, Icon, ListRow, MetricGrid, MetricTile, Screen, Section, Text } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { countryName, flag } from '@/domain/reference';
import type { PortfolioSummary, UpcomingItem, ValuePoint } from '@/domain/portfolio';
import { OPPORTUNITY_STATUSES } from '@/domain/types';
import { usePortfolio } from '@/features/portfolio/usePortfolio';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { analyzeInvestment, D, type Decimal, type Metric } from '@/lib/finance';
import { isPropertyOwner, useProfile } from '@/stores/profile';
import { useSettings, type DashboardWidget } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const portfolio = usePortfolio();
  const analyses = useAnalyses();
  const hidden = useSettings((s) => s.hiddenWidgets);
  const showSample = useSettings((s) => s.showSampleData);
  const setShowSample = useSettings((s) => s.setShowSampleData);
  const profile = useProfile();
  const visible = (w: DashboardWidget) => !hidden.includes(w);

  const summary = portfolio.data?.summary;
  const isOwner = (summary?.propertyCount ?? 0) > 0;
  const list = analyses.data ?? [];
  const refreshing = portfolio.isLoading || analyses.isRefetching;

  return (
    <Screen
      underHeader
      title={t('home.greeting')}
      headerRight={
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel={t('notifications.title')} hitSlop={10}>
            <Icon name="notifications" size={22} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/customize')} accessibilityRole="button" accessibilityLabel={t('home.customize')} hitSlop={10} testID="customize-dashboard">
            <Icon name="tune" size={22} color={colors.text} />
          </Pressable>
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={false}
          onRefresh={() => {
            void portfolio.refetch();
            void analyses.refetch();
          }}
          tintColor={colors.textSecondary}
        />
      }
      testID="home-screen"
    >
      {showSample ? <SampleBanner /> : null}

      {refreshing && !summary ? (
        <LoadingList count={2} />
      ) : isOwner && summary ? (
        <OwnerWidgets
          summary={summary}
          history={portfolio.data?.history ?? []}
          upcoming={portfolio.data?.upcoming ?? []}
          visible={visible}
        />
      ) : (
        <>
          {list.length === 0 ? (
            <Card tone="inverse" style={{ marginBottom: spacing.xxl }}>
              <Text variant="title1" color="onPrimary">
                {t('home.startTitle')}
              </Text>
              <Text variant="callout" color="onPrimary" style={{ marginTop: spacing.sm, opacity: 0.85 }}>
                {t('home.startBody')}
              </Text>
              <Button
                label={t('home.startAction')}
                variant="secondary"
                icon="analyze"
                onPress={() => router.push('/analysis/edit')}
                style={{ marginTop: spacing.lg, alignSelf: 'flex-start' }}
                testID="home-start-analysis"
              />
            </Card>
          ) : null}
          {isPropertyOwner(profile) ? (
            <Section>
              <Card>
                <Text variant="headline">{t('home.ownerEmptyTitle')}</Text>
                <Text variant="footnote" color="textSecondary" style={{ marginTop: 4 }}>
                  {t('home.ownerEmptyBody')}
                </Text>
                <Button
                  label={t('home.ownerEmptyAction')}
                  size="sm"
                  variant="secondary"
                  icon="add"
                  onPress={() => router.push('/property/edit')}
                  style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}
                />
              </Card>
            </Section>
          ) : null}
        </>
      )}

      {visible('quick_calculator') ? (
        <Section>
          <Card onPress={() => router.push('/calculator')} accessibilityLabel={t('home.quickCalcTitle')} testID="home-quick-calculator">
            <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
              <Icon name="calculator" size={22} color={colors.accentText} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">{t('home.quickCalcTitle')}</Text>
                <Text variant="footnote" color="textSecondary">
                  {t('home.quickCalcBody')}
                </Text>
              </View>
              <Icon name="chevronRight" size={14} color={colors.textTertiary} />
            </View>
          </Card>
        </Section>
      ) : null}

      {visible('recent_analyses') && list.length > 0 ? (
        <Section title={t('home.recentAnalyses')} actionLabel={t('common.viewAll')} onAction={() => router.push('/analyze')}>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {list.slice(0, 3).map((a, i, arr) => (
              <AnalysisRow key={a.id} item={a} divider={i < arr.length - 1} />
            ))}
          </Card>
        </Section>
      ) : null}

      {visible('saved_opportunities') && list.length > 0 ? <PipelineWidget statuses={list.map((a) => a.status)} /> : null}

      {visible('goals') ? <GoalsWidget /> : null}

      {list.length >= 2 ? (
        <Section>
          <Card onPress={() => router.push('/compare')} accessibilityLabel={t('home.compareTitle')}>
            <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
              <Icon name="compare" size={22} color={colors.accentText} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">{t('home.compareTitle')}</Text>
                <Text variant="footnote" color="textSecondary">
                  {t('home.compareBody')}
                </Text>
              </View>
              <Icon name="chevronRight" size={14} color={colors.textTertiary} />
            </View>
          </Card>
        </Section>
      ) : null}

      {!showSample && !isOwner && list.length === 0 ? (
        <Button
          label={t('home.exploreSample')}
          variant="ghost"
          icon="insights"
          onPress={() => setShowSample(true)}
          style={{ alignSelf: 'center', marginBottom: spacing.xxl }}
          testID="explore-sample-data"
        />
      ) : null}

      {visible('learn') ? (
        <Section title={t('home.learnTitle')}>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            <LearnList limit={3} />
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

function OwnerWidgets({
  summary: s,
  history,
  upcoming,
  visible,
}: {
  readonly summary: PortfolioSummary;
  readonly history: readonly ValuePoint[];
  readonly upcoming: readonly UpcomingItem[];
  readonly visible: (w: DashboardWidget) => boolean;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const c = s.reportingCurrency;
  const pct = (m: Metric<Decimal>) => (m.ok ? fmt.percent(m.value) : null);
  const gain = s.totalMarketValue.minus(s.totalPurchasePrice);

  return (
    <>
      {visible('portfolio_value') ? (
        <Section>
          <Card tone="inverse" testID="portfolio-value-card">
            <Text variant="overline" color="onPrimary" style={{ opacity: 0.8 }}>
              {t('home.portfolioValue')}
            </Text>
            <Text variant="figureXL" color="onPrimary" adjustsFontSizeToFit numberOfLines={1} style={{ marginTop: spacing.xs }}>
              {fmt.money(s.totalMarketValue, c, { wholeUnits: true })}
            </Text>
            <Text variant="callout" color="onPrimary" style={{ opacity: 0.85 }}>
              {t('home.equityOf', { equity: fmt.money(s.totalEquity, c, { wholeUnits: true }) })}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.xl, marginTop: spacing.lg }}>
              <View style={{ flex: 1 }}>
                <Text variant="caption" color="onPrimary" style={{ opacity: 0.75 }}>
                  {t('metrics.acquisitionCost')}
                </Text>
                <Text variant="figureS" color="onPrimary">
                  {fmt.money(s.totalAcquisitionCost, c, { compact: true })}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="caption" color="onPrimary" style={{ opacity: 0.75 }}>
                  {t('metrics.unrealizedGain')}
                </Text>
                <Text variant="figureS" color="onPrimary">
                  {fmt.money(gain, c, { compact: true, signed: true })}
                </Text>
              </View>
            </View>
            {s.includesPurchasePriceBasis ? (
              <Text variant="caption" color="onPrimary" style={{ opacity: 0.7, marginTop: spacing.md }}>
                {t('home.valueBasisNote')}
              </Text>
            ) : null}
          </Card>
        </Section>
      ) : null}

      {s.unconvertedCurrencies.length ? (
        <Section>
          <Card tone="muted">
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Icon name="currency" size={18} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="headline">{t('home.unconvertedTitle')}</Text>
                <Text variant="footnote" color="textSecondary">
                  {t('home.unconvertedBody', { currencies: s.unconvertedCurrencies.join(', '), reporting: c })}
                </Text>
                <Button label={t('home.addRate')} size="sm" variant="secondary" onPress={() => router.push('/exchange-rates')} style={{ alignSelf: 'flex-start', marginTop: spacing.sm }} />
              </View>
            </View>
          </Card>
        </Section>
      ) : null}

      {visible('cash_flow') ? (
        <Section title={t('home.cashFlowTitle')}>
          <Card>
            <MetricGrid>
              <MetricTile label={t('metrics.monthlyRent')} value={fmt.money(s.monthlyRentalIncome, c, { wholeUnits: true })} />
              <MetricTile
                label={t('metrics.monthlyCashFlow')}
                value={fmt.money(s.monthlyNetCashFlow, c, { wholeUnits: true, signed: true })}
                tone={s.monthlyNetCashFlow.isNegative() ? 'negative' : 'positive'}
              />
              <MetricTile label={t('metrics.noi')} value={fmt.money(s.annualNoi, c, { wholeUnits: true })} caption={t('common.perYear')} />
              <MetricTile label={t('metrics.occupancyRate')} value={pct(s.occupancy)} metric={s.occupancy} />
            </MetricGrid>
          </Card>
        </Section>
      ) : null}

      {visible('yields') ? (
        <Section title={t('home.yieldsTitle')}>
          <Card>
            <MetricGrid>
              <MetricTile label={t('metrics.grossYield')} value={pct(s.grossYield)} metric={s.grossYield} />
              <MetricTile label={t('metrics.netYield')} value={pct(s.netYield)} metric={s.netYield} />
            </MetricGrid>
          </Card>
        </Section>
      ) : null}

      {visible('debt') ? (
        <Section title={t('home.debtTitle')}>
          <Card>
            <MetricGrid>
              <MetricTile label={t('metrics.loanBalance')} value={fmt.money(s.totalLoanBalance, c, { wholeUnits: true })} />
              <MetricTile label={t('metrics.loanToValue')} value={pct(s.loanToValue)} metric={s.loanToValue} />
            </MetricGrid>
          </Card>
        </Section>
      ) : null}

      {visible('value_history') && history.length >= 2 ? (
        <Section title={t('home.valueHistoryTitle')}>
          <Card>
            <LineChart
              data={history.map((h) => ({ label: fmt.date(h.date, 'short'), value: h.value.toNumber() }))}
              formatValue={(v) => fmt.money(v, c, { compact: true })}
              accessibilityLabel={t('home.valueHistoryTitle')}
              height={150}
            />
          </Card>
        </Section>
      ) : null}

      {visible('allocation_country') && s.byCountry.length ? (
        <AllocationWidget
          title={t('home.allocationCountry')}
          items={s.byCountry.map((a) => ({ key: a.key, label: `${flag(a.key)} ${countryName(a.key, fmt.locale)}`, share: a.share, value: a.value }))}
          currency={c}
        />
      ) : null}

      {visible('allocation_currency') && s.byCurrency.length ? (
        <AllocationWidget
          title={t('home.allocationCurrency')}
          items={s.byCurrency.map((a) => ({ key: a.key, label: a.key, share: a.share, value: a.value }))}
          currency={c}
        />
      ) : null}

      {visible('upcoming') ? (
        <Section title={t('home.upcomingTitle')} actionLabel={upcoming.length ? t('common.viewAll') : undefined} onAction={() => router.push('/notifications')}>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {upcoming.length === 0 ? (
              <Text variant="footnote" color="textSecondary" style={{ paddingVertical: spacing.lg }}>
                {t('home.upcomingEmpty')}
              </Text>
            ) : (
              upcoming.slice(0, 4).map((u, i, arr) => (
                <ListRow
                  key={`${u.propertyId}-${u.kind}`}
                  icon={u.kind === 'rent_due' ? 'payments' : 'bank'}
                  title={t(`notifications.${u.kind}`)}
                  subtitle={`${u.propertyName} · ${fmt.date(u.dueOn)}`}
                  value={fmt.money(u.amount, u.currency, { wholeUnits: true })}
                  divider={i < arr.length - 1}
                />
              ))
            )}
          </Card>
        </Section>
      ) : null}
    </>
  );
}

function AllocationWidget({
  title,
  items,
  currency,
}: {
  readonly title: string;
  readonly items: readonly { key: string; label: string; share: Decimal; value: Decimal }[];
  readonly currency: string;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const slices = foldSlices(
    items.map((i) => ({
      key: i.key,
      label: i.label,
      share: i.share.toNumber(),
      valueLabel: `${fmt.percent(i.share, 0)} · ${fmt.money(i.value, currency, { compact: true })}`,
    })),
    t('common.other'),
    (share) => fmt.percent(share, 0),
  );
  return (
    <Section title={title}>
      <Card>
        <DonutChart slices={slices} accessibilityLabel={title} />
      </Card>
    </Section>
  );
}

const ACTIVE_STAGES: ReadonlySet<string> = new Set(['negotiating', 'offer_submitted', 'due_diligence']);

function PipelineWidget({ statuses }: { readonly statuses: readonly string[] }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of statuses) m.set(s, (m.get(s) ?? 0) + 1);
    return m;
  }, [statuses]);
  // Only stages that hold something, in pipeline order, so nine stages stay readable.
  const stages = OPPORTUNITY_STATUSES.filter((s) => (counts.get(s) ?? 0) > 0);
  return (
    <Section title={t('home.savedOpportunities')} actionLabel={t('common.viewAll')} onAction={() => router.push('/saved')}>
      <Card onPress={() => router.push('/saved')} accessibilityLabel={t('home.savedOpportunities')}>
        <Text variant="headline">{t('home.opportunitiesCount', { count: statuses.length })}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm }}>
          {stages.map((s) => (
            <Badge key={s} label={`${t(`opportunityStatus.${s}`)} · ${counts.get(s) ?? 0}`} tone={ACTIVE_STAGES.has(s) ? 'accent' : 'neutral'} />
          ))}
        </View>
      </Card>
    </Section>
  );
}

function GoalsWidget() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const profile = useProfile();
  const analyses = useAnalyses();
  const target = profile.expectedYield ? D(profile.expectedYield) : null;

  const meeting = useMemo(() => {
    if (!target || !analyses.data) return 0;
    return analyses.data.filter((a) => {
      try {
        const m = analyzeInvestment(a.inputs).metrics.grossRentalYield;
        return m.ok && m.value.greaterThanOrEqualTo(target);
      } catch {
        return false;
      }
    }).length;
  }, [analyses.data, target]);

  const hasGoals = target || profile.budget || profile.horizon || profile.targetCountries.length;
  return (
    <Section title={t('home.goalsTitle')} actionLabel={t('common.edit')} onAction={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })}>
      <Card>
        {hasGoals ? (
          <View style={{ gap: spacing.md }}>
            <MetricGrid>
              <MetricTile label={t('home.targetYield')} value={target ? fmt.percent(target, 1) : t('profile.notSet')} size="sm" />
              <MetricTile label={t('home.budget')} value={profile.budget ? t(`onboarding.budget.${profile.budget}`) : t('profile.notSet')} size="sm" />
              <MetricTile label={t('home.horizon')} value={profile.horizon ? t(`onboarding.budget.${profile.horizon}`) : t('profile.notSet')} size="sm" />
              <MetricTile
                label={t('home.targetMarkets')}
                value={profile.targetCountries.length ? profile.targetCountries.map((c) => flag(c)).join(' ') : t('profile.notSet')}
                size="sm"
              />
            </MetricGrid>
            {target && meeting > 0 ? (
              <Text variant="footnote" color="textSecondary">
                {t('home.bestMatch', { count: meeting })}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            <Text variant="footnote" color="textSecondary">
              {t('home.goalsEmpty')}
            </Text>
            <Button
              label={t('home.goalsAction')}
              size="sm"
              variant="secondary"
              onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })}
              style={{ alignSelf: 'flex-start' }}
            />
          </View>
        )}
      </Card>
    </Section>
  );
}
