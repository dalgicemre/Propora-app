/** Results for an unsaved draft, so users see the value before deciding to save. */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { AnalysisHeader } from '@/components/analysis/AnalysisHeader';
import { ResultsView } from '@/components/analysis/ResultsView';
import { NotFoundView } from '@/components/common/StateViews';
import { Button, Screen, Text } from '@/components/ui';
import { useAnalyses, useSaveAnalysis } from '@/data/hooks';
import { draftToRecord, useAnalysisDraft, validateDraft } from '@/features/analysis/draft';
import { openPaywall, usePlan } from '@/features/subscription/usePlan';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

export default function AnalysisPreviewScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const draft = useAnalysisDraft((s) => s.draft);
  const setDraft = useAnalysisDraft((s) => s.setDraft);
  const analyses = useAnalyses();
  const save = useSaveAnalysis();
  const { isPro, limits } = usePlan();
  const validation = useMemo(() => (draft ? validateDraft(draft) : null), [draft]);

  if (!draft || !validation?.valid) return <NotFoundView />;
  const ownCount = (analyses.data ?? []).filter((a) => !a.isDemo).length;
  const atLimit = !isPro && ownCount >= limits.savedAnalyses;

  const onSave = async () => {
    if (atLimit) {
      openPaywall('unlimited_analyses');
      return;
    }
    const saved = await save.mutateAsync(draftToRecord(draft, validation.inputs, t('analyzer.newTitle')));
    track('analysis_saved');
    setDraft(null);
    // Close the preview and replace the form underneath with the saved analysis.
    if (router.canDismiss()) router.dismiss();
    router.replace({ pathname: '/analysis/[id]', params: { id: saved.id } });
  };

  return (
    <Screen
      underHeader
      footer={
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label={t('results.edit')} variant="secondary" icon="edit" onPress={() => router.back()} style={{ flex: 1 }} />
            <Button
              label={t('results.save')}
              icon="bookmark"
              loading={save.isPending}
              onPress={() => void onSave()}
              style={{ flex: 1.4 }}
              testID="preview-save"
            />
          </View>
          {!isPro ? (
            <Text variant="caption" color="textTertiary" align="center">
              {t('results.saveLimit', { limit: limits.savedAnalyses })}
            </Text>
          ) : null}
        </View>
      }
      testID="analysis-preview"
    >
      <ResultsView
        inputs={validation.inputs}
        provenance={draft.provenance}
        priceKind={draft.priceKind}
        header={
          <AnalysisHeader
            name={draft.name}
            propertyType={draft.propertyType}
            country={draft.country}
            city={draft.city}
            priceKind={draft.priceKind}
            unsaved
            demoListing={draft.listingOrigin?.kind === 'demo'}
          />
        }
      />
    </Screen>
  );
}
