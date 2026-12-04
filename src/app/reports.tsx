/** PDF reports (Pro): a portfolio summary and any saved analysis. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ProGate } from '@/components/common/ProGate';
import { Card, ListRow, Screen, Section, Text } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useAnalyses } from '@/data/hooks';
import type { SavedAnalysis } from '@/domain/types';
import { computeResults, defaultHorizon } from '@/features/analysis/compute';
import { usePortfolio } from '@/features/portfolio/usePortfolio';
import { analysisReportHtml, portfolioReportHtml, sharePdf } from '@/features/reports/pdf';
import { usePlan } from '@/features/subscription/usePlan';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { reportError } from '@/lib/monitoring';
import { useTheme } from '@/theme/ThemeProvider';

export default function ReportsScreen() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const { isPro, limits } = usePlan();
  const portfolio = usePortfolio();
  const analyses = useAnalyses();
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (key: string, kind: 'portfolio' | 'analysis', make: () => { html: string; title: string } | null) => {
    const doc = make();
    if (!doc) return;
    setBusy(key);
    try {
      await sharePdf(doc.html, doc.title);
      track('report_exported', { kind });
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('common.errorBody'));
    } finally {
      setBusy(null);
    }
  };

  const portfolioReport = () =>
    void run('portfolio', 'portfolio', () =>
      portfolio.data ? { html: portfolioReportHtml({ summary: portfolio.data.summary, t, fmt, today: todayIso() }), title: t('reports.portfolio') } : null,
    );

  const analysisReport = (a: SavedAnalysis) =>
    void run(a.id, 'analysis', () => {
      const outcome = computeResults({
        inputs: a.inputs,
        provenance: a.provenance,
        priceKind: a.priceKind,
        horizonYears: defaultHorizon(a.inputs, limits.projectionYears),
        withScenarios: false,
      });
      return outcome.ok ? { html: analysisReportHtml({ saved: a, results: outcome.results, t, fmt, today: todayIso() }), title: a.name } : null;
    });

  const items = [...(analyses.data ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const hasProperties = (portfolio.data?.summary.propertyCount ?? 0) > 0;

  return (
    <Screen underHeader testID="reports-screen">
      <Text color="textSecondary" style={{ marginBottom: spacing.xl }}>
        {t('reports.body')}
      </Text>
      {!isPro ? <ProGate feature="reports" message={t('reports.locked')} /> : null}
      <Section title={t('reports.portfolio')} caption={t('reports.portfolioBody')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow
            icon="pieChart"
            title={busy === 'portfolio' ? t('reports.generating') : t('reports.portfolio')}
            subtitle={hasProperties ? undefined : t('portfolio.emptyTitle')}
            onPress={!isPro || !hasProperties || busy ? undefined : portfolioReport}
            trailing={!isPro ? <Text variant="caption" color="textTertiary">{t('common.pro')}</Text> : undefined}
            divider={false}
            testID="report-portfolio"
          />
        </Card>
      </Section>
      <Section title={t('reports.analysis')}>
        {items.length === 0 ? (
          <Card tone="muted" onPress={() => router.push('/analysis/edit')}>
            <Text variant="footnote" color="textSecondary">
              {t('analyze.emptyBody')}
            </Text>
          </Card>
        ) : (
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {items.map((a, i) => (
              <ListRow
                key={a.id}
                icon="document"
                title={busy === a.id ? t('reports.generating') : a.name}
                subtitle={a.isDemo ? t('common.sample') : fmt.date(a.updatedAt)}
                onPress={!isPro || busy ? undefined : () => analysisReport(a)}
                divider={i < items.length - 1}
              />
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}
