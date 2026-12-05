import { router } from 'expo-router';
import { View } from 'react-native';

import { LoadingList, ErrorView } from '@/components/common/StateViews';
import { AnalysisRow } from '@/components/lists/AnalysisRow';
import { Card, EmptyState, Icon, ListRow, Screen, Section, Text, type IconName } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Araçlar: the financial tools, for after a home is found. Investment
 * analysis, the quick calculator, mortgage, saved reports, the portfolio and
 * its overview.
 */
export default function AnalyzeScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const analyses = useAnalyses();
  const list = analyses.data ?? [];

  const tools: readonly { icon: IconName; label: string; onPress: () => void; testID: string }[] = [
    { icon: 'calculator', label: t('analyze.quick'), onPress: () => router.push('/calculator'), testID: 'tool-quick' },
    { icon: 'compare', label: t('analyze.compare'), onPress: () => router.push('/compare'), testID: 'tool-compare' },
    {
      icon: 'bank',
      label: t('analyze.mortgage'),
      onPress: () => router.push({ pathname: '/calculator', params: { mode: 'mortgage' } }),
      testID: 'tool-mortgage',
    },
    { icon: 'document', label: t('analyze.reports'), onPress: () => router.push('/reports'), testID: 'tool-reports' },
  ];

  return (
    <Screen title={t('analyze.title')} subtitle={t('analyze.subtitle')} testID="analyze-screen">
      <Section>
        <Card tone="inverse" onPress={() => router.push('/analysis/edit')} accessibilityLabel={t('analyze.newAnalysis')} testID="new-analysis">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Icon name="add" size={24} color={colors.onPrimary} />
            <View style={{ flex: 1 }}>
              <Text variant="title2" color="onPrimary">
                {t('analyze.newAnalysis')}
              </Text>
              <Text variant="footnote" color="onPrimary" style={{ opacity: 0.8 }}>
                {t('analyze.newAnalysisBody')}
              </Text>
            </View>
          </View>
        </Card>
      </Section>

      <Section>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {tools.map((tool) => (
            <Card key={tool.testID} onPress={tool.onPress} accessibilityLabel={tool.label} testID={tool.testID} style={{ flexBasis: '46%', flexGrow: 1 }}>
              <Icon name={tool.icon} size={22} color={colors.accentText} />
              <Text variant="headline" style={{ marginTop: spacing.sm }}>
                {tool.label}
              </Text>
            </Card>
          ))}
        </View>
      </Section>

      <Section>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow icon="portfolio" title={t('analyze.portfolio')} onPress={() => router.push('/portfolio')} testID="tool-portfolio" />
          <ListRow icon="home" title={t('analyze.overview')} onPress={() => router.push('/overview')} divider={false} testID="tool-overview" />
        </Card>
      </Section>

      <Section title={t('analyze.saved')}>
        {analyses.isLoading ? (
          <LoadingList />
        ) : analyses.error ? (
          <ErrorView onRetry={() => void analyses.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState
            icon="analyze"
            title={t('analyze.emptyTitle')}
            body={t('analyze.emptyBody')}
            actionLabel={t('analyze.newAnalysis')}
            onAction={() => router.push('/analysis/edit')}
          />
        ) : (
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {list.map((a, i) => (
              <AnalysisRow key={a.id} item={a} divider={i < list.length - 1} />
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}
