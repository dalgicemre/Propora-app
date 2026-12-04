/** Saved opportunities, filtered by pipeline stage. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ErrorView, LoadingList } from '@/components/common/StateViews';
import { AnalysisRow } from '@/components/lists/AnalysisRow';
import { Card, Chip, EmptyState, Screen } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { OPPORTUNITY_STATUSES, type OpportunityStatus } from '@/domain/types';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

type Filter = OpportunityStatus | 'all';

function isStatus(value: string | undefined): value is OpportunityStatus {
  return (OPPORTUNITY_STATUSES as readonly string[]).includes(value ?? '');
}

export default function SavedScreen() {
  const params = useLocalSearchParams<{ status?: string }>();
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const analyses = useAnalyses();
  const [filter, setFilter] = useState<Filter>(isStatus(params.status) ? params.status : 'all');

  const items = (analyses.data ?? [])
    .filter((a) => filter === 'all' || a.status === filter)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const count = (s: Filter) => (analyses.data ?? []).filter((a) => s === 'all' || a.status === s).length;

  return (
    <Screen underHeader testID="saved-screen">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.lg, marginHorizontal: -spacing.xs }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xs }}>
          {(['all', ...OPPORTUNITY_STATUSES] as const).map((s) => (
            <Chip
              key={s}
              label={`${s === 'all' ? t('saved.all') : t(`opportunityStatus.${s}`)} · ${count(s)}`}
              selected={filter === s}
              onPress={() => setFilter(s)}
              testID={`saved-filter-${s}`}
            />
          ))}
        </View>
      </ScrollView>

      {analyses.isLoading ? (
        <LoadingList />
      ) : analyses.error ? (
        <ErrorView onRetry={() => void analyses.refetch()} />
      ) : items.length === 0 ? (
        (analyses.data ?? []).length === 0 ? (
          <EmptyState
            icon="analyze"
            title={t('analyze.emptyTitle')}
            body={t('analyze.emptyBody')}
            actionLabel={t('analyze.newAnalysis')}
            onAction={() => router.push('/analysis/edit')}
          />
        ) : (
          <EmptyState icon="bookmark" title={t('saved.empty')} body={t('analyze.emptyBody')} />
        )
      ) : (
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          {items.map((a, i) => (
            <AnalysisRow key={a.id} item={a} divider={i < items.length - 1} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
