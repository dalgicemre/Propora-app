import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { LearnList } from '@/components/lists/LearnList';
import { Button, Card, Icon, ListRow, Screen, Section, Text } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { countryName, flag } from '@/domain/reference';
import { OPPORTUNITY_STATUSES, type OpportunityStatus } from '@/domain/types';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { useProfile } from '@/stores/profile';
import { useTheme } from '@/theme/ThemeProvider';


export default function DiscoverScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const locale = useLocale();
  const analyses = useAnalyses();
  const targets = useProfile((s) => s.targetCountries);

  const counts = useMemo(() => {
    const m = new Map<OpportunityStatus, number>();
    for (const a of analyses.data ?? []) m.set(a.status, (m.get(a.status) ?? 0) + 1);
    return m;
  }, [analyses.data]);
  const total = analyses.data?.length ?? 0;

  return (
    <Screen title={t('discover.title')} subtitle={t('discover.subtitle')} testID="discover-screen">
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
          <ListRow icon="search" title={t('discover.analyzeListing')} subtitle={t('discover.analyzeListingBody')} onPress={() => router.push('/analysis/edit')} />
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

      <Section title={t('discover.markets')}>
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
        ) : (
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {targets.map((code, i) => (
              <ListRow
                key={code}
                leading={<Text variant="title2">{flag(code)}</Text>}
                title={countryName(code, locale)}
                subtitle={t('discover.analyzeIn', { country: countryName(code, locale) })}
                onPress={() => router.push({ pathname: '/analysis/edit', params: { country: code } })}
                divider={i < targets.length - 1}
              />
            ))}
          </Card>
        )}
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <Icon name="info" size={14} color={colors.textTertiary} />
          <Text variant="caption" color="textTertiary" style={{ flex: 1 }}>
            {t('discover.noMarketData')}
          </Text>
        </View>
      </Section>

      <Section title={t('discover.learn')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <LearnList />
        </Card>
      </Section>
    </Screen>
  );
}
