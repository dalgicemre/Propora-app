import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { LearnList } from '@/components/lists/LearnList';
import { Button, Card, Icon, ListRow, Screen, Section, Text } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { countryName, flag } from '@/domain/reference';
import { OPPORTUNITY_STATUSES, type OpportunityStatus } from '@/domain/types';
import { MARKETS, marketsInCountry, PILOT_MARKET } from '@/features/listings/markets';
import { hasLiveSource } from '@/features/listings/providers';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { useProfile } from '@/stores/profile';
import { useTheme } from '@/theme/ThemeProvider';

export default function DiscoverScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const locale = useLocale();
  const analyses = useAnalyses();
  const targets = useProfile((s) => s.targetCountries);

  const counts = useMemo(() => {
    const m = new Map<OpportunityStatus, number>();
    for (const a of analyses.data ?? []) m.set(a.status, (m.get(a.status) ?? 0) + 1);
    return m;
  }, [analyses.data]);
  const total = analyses.data?.length ?? 0;
  // Target countries with no property search yet; countries with a market are listed by market.
  const otherTargets = targets.filter((code) => marketsInCountry(code).length === 0);

  return (
    <Screen title={t('discover.title')} subtitle={t('discover.subtitle')} testID="discover-screen">
      <Section title={t('discover.findProperties')}>
        <Card
          onPress={() => router.push({ pathname: '/listings', params: { market: PILOT_MARKET.id } })}
          accessibilityLabel={`${t('discover.searchTitle')}. ${t('discover.searchBody')}`}
          testID="discover-search"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radii.md,
                backgroundColor: colors.surfaceMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="search" size={20} color={colors.accentText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="headline">{t('discover.searchTitle')}</Text>
              <Text variant="footnote" color="textSecondary">
                {t('discover.searchBody')}
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.textTertiary} />
          </View>
        </Card>
      </Section>

      <Section title={t('discover.markets')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          {MARKETS.map((m, i) => (
            <ListRow
              key={m.id}
              testID={`market-${m.id}`}
              leading={<Text variant="title2">{flag(m.country)}</Text>}
              title={`${t(`markets.${m.id}`)}, ${countryName(m.country, locale)}`}
              subtitle={hasLiveSource(m.id) ? t('discover.marketSearch') : t('discover.marketDemoOnly')}
              onPress={() => router.push({ pathname: '/listings', params: { market: m.id } })}
              divider={i < MARKETS.length - 1 || otherTargets.length > 0}
            />
          ))}
          {otherTargets.map((code, i) => (
            <ListRow
              key={code}
              testID={`market-country-${code}`}
              leading={<Text variant="title2">{flag(code)}</Text>}
              title={countryName(code, locale)}
              subtitle={t('discover.marketNoListings')}
              onPress={() => router.push({ pathname: '/listings', params: { country: code } })}
              divider={i < otherTargets.length - 1}
            />
          ))}
        </Card>
        {targets.length === 0 ? (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('discover.marketsEmpty')}
            </Text>
            <Button
              label={t('discover.marketsAction')}
              size="sm"
              variant="secondary"
              onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })}
              style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
            />
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <Icon name="info" size={14} color={colors.textTertiary} />
          <Text variant="caption" color="textTertiary" style={{ flex: 1 }}>
            {t('discover.noMarketData')}
          </Text>
        </View>
      </Section>

      <Section title={t('discover.pipeline')} actionLabel={total ? t('common.viewAll') : undefined} onAction={() => router.push('/saved')}>
        {total === 0 ? (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('discover.pipelineEmpty')}
            </Text>
          </Card>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {OPPORTUNITY_STATUSES.map((s) => (
              <Card
                key={s}
                onPress={() => router.push({ pathname: '/saved', params: { status: s } })}
                accessibilityLabel={`${t(`opportunityStatus.${s}`)}: ${counts.get(s) ?? 0}`}
                style={{ flexBasis: '30%', flexGrow: 1 }}
              >
                <Text variant="figureM">{counts.get(s) ?? 0}</Text>
                <Text variant="caption" color="textSecondary" numberOfLines={1}>
                  {t(`opportunityStatus.${s}`)}
                </Text>
              </Card>
            ))}
          </View>
        )}
      </Section>

      <Section title={t('discover.tools')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow icon="analyze" title={t('discover.analyzeListing')} subtitle={t('discover.analyzeListingBody')} onPress={() => router.push('/analysis/edit')} />
          <ListRow icon="compare" title={t('discover.compare')} subtitle={t('discover.compareBody')} onPress={() => router.push('/compare')} />
          <ListRow
            icon="bank"
            title={t('discover.mortgage')}
            subtitle={t('discover.mortgageBody')}
            onPress={() => router.push({ pathname: '/calculator', params: { mode: 'mortgage' } })}
          />
          <ListRow
            icon="currency"
            title={t('discover.exchangeRates')}
            subtitle={t('discover.exchangeRatesBody')}
            onPress={() => router.push('/exchange-rates')}
            divider={false}
          />
        </Card>
      </Section>

      <Section title={t('discover.learn')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <LearnList />
        </Card>
      </Section>
    </Screen>
  );
}
